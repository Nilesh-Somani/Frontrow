# Real-Time Notification & WebRTC Signaling Architecture

This document describes the design, protocols, URL normalization, and implementation of the Frontrow real-time communication stack. The platform combines persistent **Server-Sent Events (SSE)** for unidirectional push notifications with a lightweight **REST-to-SSE WebRTC Signaling Layer** and a persistent **Newsletter Subscription** system.

---

## 1. Architectural Overview

Frontrow employs a hybrid real-time model that avoids heavyweight stateful WebSocket servers:
1. **Server-Sent Events (SSE):** Provides an HTTP-native, persistent downstream pipe (`/api/notifications/stream`) with multi-tab multiplexing, 25-second keep-alive heartbeats, and automatic browser `EventSource` reconnection.
2. **REST Signaling Endpoints:** Upstream WebRTC signals (`join`, `leave`, `offer`, `answer`, `candidate`) are sent via standard REST POST requests (`POST /api/notifications/signal` or its alias `POST /api/notifications/webrtc-signal`) and forwarded over SSE to target peers.
3. **Newsletter Engine:** Supports both guest visitors and authenticated users via `/api/notifications/newsletter/*` with cryptographic `unsubscribeToken` support.

```mermaid
flowchart TB
    subgraph Client ["Client Browser (React 19)"]
        UI[Notification UI & Popups]
        RTCPeer[RTCPeerConnection]
        UrlHelper[notificationUrl.js: buildNotificationsStreamUrl]
        Hook[useNotifications Hook]
    end

    subgraph Server ["Backend (Node.js + Express)"]
        SSEHub[SSE Connection Pool (sseClients Map)]
        SignalHub[WebRTC Room Manager (webrtcRooms Map)]
        NotifService[Notification Dispatcher & Reminder Deduplicator]
    end

    subgraph Database ["Persistence Layer"]
        MongoDB[(MongoDB: Notification & NewsletterSubscriber)]
    end

    UI --> Hook
    Hook --> UrlHelper
    UrlHelper -- "1. GET /api/notifications/stream?token=<jwt>" --> SSEHub
    Hook -- "2. POST /api/notifications/signal | /webrtc-signal" --> SignalHub
    NotifService -- "3. Persist Notification" --> MongoDB
    NotifService -- "4. Push Alert" --> SSEHub
    SignalHub -- "5. Forward Signaling Packets" --> SSEHub
    SSEHub -- "6. SSE Data Packets" --> Hook
    Hook --> RTCPeer
```

---

## 2. Client Stream URL Normalization (`client/src/utils/notificationUrl.js`)

Because `VITE_API_URL` may be configured with or without a trailing `/api` or `/` (or left unset in same-origin Docker deployments), `buildNotificationsStreamUrl(rawApiUrl, token)` guarantees a valid stream endpoint:
- In production builds (`import.meta.env.PROD`) when `VITE_API_URL` is unset, it falls back to `window.location.origin` (or `http://localhost:5000` in dev).
- Strips trailing slashes and avoids `/api/api` duplication, always resolving to:
  ```text
  <baseOrigin>/api/notifications/stream?token=<encodedJwt>
  ```
- Authentication on the server uses `protect` (which reads `?token=<jwt>`, `Authorization: Bearer <token>`, or the HTTP-only `eh_auth_token` cookie via `extractTokenFromRequest`) and enforces `requirePermission("notifications_view")`.

---

## 3. Notification Dispatch & Consumption Flow

```mermaid
sequenceDiagram
    autonumber
    actor Attendee as User Browser
    participant SSE as Express SSE Stream
    participant Service as Notification Service
    participant DB as MongoDB
    actor Organizer as Organizer / Admin

    Attendee->>SSE: GET /api/notifications/stream?token=<jwt>
    SSE-->>Attendee: HTTP 200 text/event-stream (X-Accel-Buffering: no)
    SSE-->>Attendee: event: connected { userId, timestamp }
    loop Every 25 seconds
        SSE-->>Attendee: : heartbeat
    end

    Note over Organizer, Service: System or Organizer triggers an alert
    Organizer->>Service: Booking Confirmed / Event Moderated / Attendee Message
    Service->>DB: Notification.create({ recipient, type, title, message, action, data })
    Service->>SSE: Lookup recipient Set<Response> in sseClients Map
    SSE-->>Attendee: data: { type: "notification", notification: { ... } }
    Attendee->>Attendee: Dispatch Redux update + Show NotificationPopup
```

---

## 4. WebRTC Signaling Flow via SSE

Both `POST /api/notifications/signal` and `POST /api/notifications/webrtc-signal` invoke `webrtcSignal` (requires `protect` and `requirePermission("notifications_manage")`):

```mermaid
sequenceDiagram
    autonumber
    actor PeerA as Peer A (Organizer)
    participant Server as Express Server (SSE + REST)
    actor PeerB as Peer B (Attendee)

    PeerA->>Server: POST /api/notifications/signal { room: "stage-1", type: "join" }
    Server-->>PeerB: SSE: { type: "webrtc_peer_joined", peerId: "peerA", room: "stage-1" }

    PeerA->>Server: POST /api/notifications/webrtc-signal { targetPeerId: "peerB", type: "offer", signalData: sdpOffer }
    Server-->>PeerB: SSE: { type: "webrtc_offer", fromPeerId: "peerA", signalData: sdpOffer }

    PeerB->>PeerB: setRemoteDescription(offer) & createAnswer()
    PeerB->>Server: POST /api/notifications/signal { targetPeerId: "peerA", type: "answer", signalData: sdpAnswer }
    Server-->>PeerA: SSE: { type: "webrtc_answer", fromPeerId: "peerB", signalData: sdpAnswer }

    Note over PeerA, PeerB: ICE Candidate Exchange
    PeerA->>Server: POST /api/notifications/signal { targetPeerId: "peerB", type: "candidate", signalData: iceCandidate }
    Server-->>PeerB: SSE: { type: "webrtc_candidate", fromPeerId: "peerA", signalData: iceCandidate }

    Note over PeerA, PeerB: Direct P2P Media / Data Channel Established
```

---

## 5. Packet Specifications & Notification Action Safety

### 5.1 System & Booking Notification Packet
```json
{
  "type": "notification",
  "notification": {
    "_id": "673cf82a0e2417c8008a32b2",
    "recipient": "673cf8290e2417c8008a32b1",
    "sender": null,
    "type": "booking_confirmed",
    "title": "Booking Confirmed!",
    "message": "Your booking for Global Tech Summit 2026 has been confirmed.",
    "action": {
      "type": "internal-navigation",
      "destination": "/my-bookings"
    },
    "data": {
      "bookingId": "673cf8400e2417c8008a32d1",
      "eventId": "673cf8300e2417c8008a32b5"
    },
    "isRead": false,
    "readAt": null,
    "createdAt": "2026-12-11T10:00:00.000Z"
  }
}
```
- **Action URL Sanitization:** `notification.service.js` only allows safe `internal-navigation` relative paths (starting with `/`) and rejects external/unsafe `javascript:` or `http(s):` action destinations.
- **Daily Organizer Reminder Deduplication:** `checkAndSendOrganizerProfileReminder(user)` avoids duplicating unread or same-day read `organizer_profile_incomplete` reminders across `GET /api/users/me` refreshes.

### 5.2 WebRTC Signal Packets
- **Peer Joined:** `{ "type": "webrtc_peer_joined", "peerId": "<userId>", "room": "global" }`
- **SDP Offer / Answer Relay:** `{ "type": "webrtc_offer", "fromPeerId": "<userId>", "room": "global", "signalData": { "type": "offer", "sdp": "..." } }`
- **ICE Candidate Relay:** `{ "type": "webrtc_candidate", "fromPeerId": "<userId>", "room": "global", "signalData": { "candidate": "...", "sdpMid": "0", "sdpMLineIndex": 0 } }`

---

## 6. Connection Lifecycle, Reconnection & REST Endpoints

1. **Multi-Tab Support:** `sseClients` maps each `userId` to a `Set<Response>`, pushing alerts simultaneously to all open tabs.
2. **Keep-Alive & Proxy Buffering:** `streamNotifications` sets `X-Accel-Buffering: no`, `Cache-Control: no-cache`, and writes `: heartbeat\n\n` every 25 seconds so reverse proxies (Render, NGINX) do not close idle streams.
3. **Graceful Teardown:** On `"close"`, the stream clears its heartbeat interval and removes the user from active `webrtcRooms`.
4. **REST Synchronization:**
   - `GET /api/notifications` & `GET /api/notifications/unread-count` reconcile alerts missed while offline.
   - `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, and `DELETE /api/notifications/:id` manage read/deletion state with strict recipient ownership checks.
   - `GET /api/notifications/newsletter/status`, `POST /api/notifications/newsletter/subscribe`, and `POST /api/notifications/newsletter/unsubscribe` manage newsletter subscriptions using `optionalAuth`.
