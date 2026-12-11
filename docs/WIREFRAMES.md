# Frontrow — Architectural UI Wireframes

High-fidelity architectural wireframes for Frontrow's 5 core pages, mapped directly to the production React components, Tailwind CSS grid structures, and element placements in `client/src/`.

| # | Page / Flow | Source Components | Preview Asset |
| :--- | :--- | :--- | :--- |
| 1 | Landing Page | `Navbar.jsx`, `Home.jsx`, `EventGridCard.jsx`, `Footer.jsx` | [wireframe-landing.png](assets/wireframe-landing.png) |
| 2 | Event Discovery | `Navbar.jsx`, `Events.jsx`, `EventGridCard.jsx`, `Footer.jsx` | [wireframe-event-discovery.png](assets/wireframe-event-discovery.png) |
| 3 | Event Details & Checkout | `EventDetails.jsx`, `Booking.jsx`, `TicketPassCard.jsx` | [wireframe-event-details-checkout.png](assets/wireframe-event-details-checkout.png) |
| 4 | Organizer Dashboard | `Navbar.jsx`, `OrganizerDashboard.jsx`, `Footer.jsx` | [wireframe-organizer-dashboard.png](assets/wireframe-organizer-dashboard.png) |
| 5 | Admin Panel | `AdminShell.jsx`, `AdminSidebar.jsx`, `AdminDashboard.jsx`, `Footer.jsx` | [wireframe-admin-panel.png](assets/wireframe-admin-panel.png) |

---

## 1. Landing Page (`Home.jsx`)

- **Route / Component:** `/` (`Home.jsx`)
- **Rendered High-Res PNG:** [`docs/assets/wireframe-landing.png`](assets/wireframe-landing.png) (2880 × 4380 px @2x)

![1. Landing Page (`Home.jsx`)](assets/wireframe-landing.png)

### Component & Grid Mapping

| Section | React Component / Layout Grid | Key UI Elements |
| :--- | :--- | :--- |
| Fixed `Navbar` | `Navbar.jsx` (`h-16 max-w-7xl flex justify-between`) | Notched-ticket `BrandIcon` + `Frontrow`, `Home | Events | Categories`, `EN · INR` pill, `Sign In` / `Sign Up` |
| Hero & Search Card | `Home.jsx` (`relative pb-16` + `max-w-5xl grid lg:grid-cols-4`) | Dark `/hero-bg` gradient scrim, "Discover Amazing Events Near You", elevated 4-col search (`Search Event`, `Category`, `Location`, `Event Date` + `Search Events`) |
| Browse by Category | `Home.jsx` (`grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6`) | 6 circular category icon cards + `All Categories` outlined CTA |
| Featured Events | `Home.jsx` + `EventGridCard.jsx` (`grid sm:grid-cols-2 lg:grid-cols-3`) | 3-col grid with cover wireframe, mode/price pill, bookmark + rating, bookings count, date/time, location, `View Details` |
| Upcoming Events | `Home.jsx` (`overflow-x-auto` pills + `lg:grid-cols-3`) | Horizontal category filter pills + 3-col `EventGridCard` grid |
| Newsletter, Stats & Footer | `Home.jsx` + `Footer.jsx` (`grid-cols-2 md:grid-cols-4` + `bg-teal-800`) | `Stay Updated` purple-pink banner, 4-col stats (`Events Hosted`, `Happy Attendees`, `Event Organizers`, `Cities Covered`), structured `Footer` |

<details>
<summary>View Clean Architectural SVG Source (1440 × 2190)</summary>

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 2190" width="1440" height="2190">
  
  <defs>
    <linearGradient id="home-brandGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <linearGradient id="home-indigoGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#9333EA"/>
    </linearGradient>
    <linearGradient id="home-heroBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="home-passBanner" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#3B0764"/>
      <stop offset="55%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <filter id="home-shadow" x="-4%" y="-4%" width="108%" height="112%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0F172A" flood-opacity="0.06"/>
    </filter>
    <filter id="home-shadowLg" x="-6%" y="-6%" width="112%" height="118%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0F172A" flood-opacity="0.16"/>
    </filter>
  </defs>
  <rect width="1440" height="2190" fill="#F8FAFC"/>
  <g id="home-navbar">
    <rect x="0" y="0" width="1440" height="64" fill="#FFFFFF"/>
    <line x1="0" y1="64" x2="1440" y2="64" stroke="#E2E8F0" stroke-width="1.2"/>
    <g transform="translate(80, 17)">
    <rect width="30" height="30" rx="8" fill="url(#home-brandGrad)"/>
    <g transform="scale(1.25)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="120" y="37" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#0F172A" letter-spacing="-0.3">Frontrow</text>
    <rect x="592" y="16" width="57.6" height="32" rx="6" fill="#F5F3FF"/><text x="620.8" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#7C3AED">Home</text><text x="697.8000000000001" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Events</text><text x="797" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Categories</text>
    
      <rect x="1278" y="15" width="82" height="34" rx="8" fill="url(#home-brandGrad)"/>
      <text x="1319" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#FFFFFF">Sign Up</text>
      <text x="1241" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="500" fill="#334155">Sign In</text>
      <rect x="1120" y="17" width="82" height="30" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1161" y="35.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">EN · INR</text>
    
  </g>

  <!-- HERO -->
  <g id="home-hero">
    <rect x="0" y="64" width="1440" height="430" fill="url(#home-heroBg)"/>
    <circle cx="320" cy="200" r="220" fill="#7C3AED" fill-opacity="0.14"/>
    <circle cx="1120" cy="220" r="200" fill="#DB2777" fill-opacity="0.12"/>
    <text x="720" y="128" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="44" font-weight="800" fill="#FFFFFF" letter-spacing="-0.8">Discover Amazing</text>
    <text x="720" y="180" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="44" font-weight="800" fill="#DDD6FE" letter-spacing="-0.8">Events Near You</text>
    <text x="720" y="218" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15.5" fill="#CBD5E1">Join thousands of attendees exploring live music, tech conferences, workshops, and sports tournaments.</text>

    <rect x="208" y="252" width="1024" height="164" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2" filter="url(#home-shadowLg)"/>
    <g transform="translate(232, 274)">
      <text x="0" y="14" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">Search Event</text>
      <rect x="0" y="22" width="228" height="40" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="14" y="46" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#94A3B8">Keywords, artist, title...</text>

      <text x="246" y="14" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">Category</text>
      <rect x="246" y="22" width="228" height="40" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="260" y="46" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#475569">All Categories</text>
      <text x="458" y="46" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">▾</text>

      <text x="492" y="14" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">Location</text>
      <rect x="492" y="22" width="228" height="40" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="506" y="46" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#94A3B8">City, state, venue...</text>

      <text x="738" y="14" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">Event Date</text>
      <rect x="738" y="22" width="238" height="40" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="752" y="46" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#94A3B8">Select date</text>

      <rect x="806" y="80" width="170" height="40" rx="8" fill="url(#home-brandGrad)"/>
      <text x="891" y="104" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#FFFFFF">Search Events</text>
    </g>
  </g>

  <!-- BROWSE BY CATEGORY -->
  <g id="home-categories">
    <rect x="0" y="494" width="1440" height="262" fill="#FFFFFF"/>
    <line x1="0" y1="756" x2="1440" y2="756" stroke="#E2E8F0" stroke-width="1"/>
    <text x="80" y="546" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="26" font-weight="700" fill="#0F172A">Browse by Category</text>
    <text x="80" y="570" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" fill="#64748B">Explore top performing categories across popular interests</text>
    <rect x="1186" y="530" width="174" height="36" rx="8" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.2"/>
    <text x="1273" y="553" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#7C3AED">All Categories →</text>
    
      <rect x="80" y="605" width="196.66666666666666" height="124" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <circle cx="178.33333333333331" cy="645" r="22" fill="#EDE9FE" stroke="#DDD6FE" stroke-width="1"/>
      <text x="178.33333333333331" y="651" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#7C3AED">♪</text>
      <text x="178.33333333333331" y="688" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#0F172A">Music</text>
      <text x="178.33333333333331" y="707" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">42 Events</text>
    
      <rect x="296.66666666666663" y="605" width="196.66666666666666" height="124" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <circle cx="394.99999999999994" cy="645" r="22" fill="#EDE9FE" stroke="#DDD6FE" stroke-width="1"/>
      <text x="394.99999999999994" y="651" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#7C3AED">⌘</text>
      <text x="394.99999999999994" y="688" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#0F172A">Technology</text>
      <text x="394.99999999999994" y="707" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">38 Events</text>
    
      <rect x="513.3333333333333" y="605" width="196.66666666666666" height="124" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <circle cx="611.6666666666666" cy="645" r="22" fill="#EDE9FE" stroke="#DDD6FE" stroke-width="1"/>
      <text x="611.6666666666666" y="651" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#7C3AED">★</text>
      <text x="611.6666666666666" y="688" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#0F172A">Sports</text>
      <text x="611.6666666666666" y="707" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">27 Events</text>
    
      <rect x="730" y="605" width="196.66666666666666" height="124" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <circle cx="828.3333333333334" cy="645" r="22" fill="#EDE9FE" stroke="#DDD6FE" stroke-width="1"/>
      <text x="828.3333333333334" y="651" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#7C3AED">◈</text>
      <text x="828.3333333333334" y="688" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#0F172A">Arts &amp; Design</text>
      <text x="828.3333333333334" y="707" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">31 Events</text>
    
      <rect x="946.6666666666666" y="605" width="196.66666666666666" height="124" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <circle cx="1045" cy="645" r="22" fill="#EDE9FE" stroke="#DDD6FE" stroke-width="1"/>
      <text x="1045" y="651" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#7C3AED">☕</text>
      <text x="1045" y="688" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#0F172A">Food &amp; Drink</text>
      <text x="1045" y="707" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">19 Events</text>
    
      <rect x="1163.3333333333333" y="605" width="196.66666666666666" height="124" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <circle cx="1261.6666666666665" cy="645" r="22" fill="#EDE9FE" stroke="#DDD6FE" stroke-width="1"/>
      <text x="1261.6666666666665" y="651" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#7C3AED">▤</text>
      <text x="1261.6666666666665" y="688" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#0F172A">Business</text>
      <text x="1261.6666666666665" y="707" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">24 Events</text>
    
  </g>

  <!-- FEATURED EVENTS -->
  <g id="home-featured">
    <text x="80" y="804" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="26" font-weight="700" fill="#0F172A">Featured Events</text>
    <text x="80" y="828" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" fill="#64748B">Don't miss these trending experiences</text>
    <rect x="1202" y="788" width="158" height="36" rx="8" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.2"/>
    <text x="1281" y="811" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#7C3AED">View All Events →</text>

    <g transform="translate(80, 854)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#home-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="129.1" height="22" rx="11" fill="#7C3AED"/>
    <text x="76.55" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Physical · ₹1,499</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.9 (42)</text>

    <rect x="12" y="118" width="95.6" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 128 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 May 18, 2026   •   🕒 6:00 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Sonic Horizon Music &amp; Tech Fest</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Palace Grounds, Bengaluru</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by Apex Live Events</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="49" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="42.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Music</text>
    <rect x="73" y="293" width="80" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="113" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Technology</text>
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
    <g transform="translate(516, 854)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#home-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="103.89999999999999" height="22" rx="11" fill="#7C3AED"/>
    <text x="63.949999999999996" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Online · Free</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.8 (29)</text>

    <rect x="12" y="118" width="95.6" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 310 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 May 24, 2026   •   🕒 10:00 AM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">AI Systems &amp; Architecture Summit</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Online via Zoom</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by DevGuild Global</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="80" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="58" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Technology</text>
    <rect x="104" y="293" width="67.6" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="137.8" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Business</text>
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
    <g transform="translate(952, 854)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#home-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="103.89999999999999" height="22" rx="11" fill="#7C3AED"/>
    <text x="63.949999999999996" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Hybrid · ₹899</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.7 (18)</text>

    <rect x="12" y="118" width="89.8" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 74 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 Jun 02, 2026   •   🕒 4:30 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Design Craft &amp; Motion Expo</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Nehru Centre, Mumbai</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by Studio Meridian</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="98.60000000000001" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="67.30000000000001" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Arts &amp; Design</text>
    <rect x="122.60000000000001" y="293" width="73.80000000000001" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="159.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Workshops</text>
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
  </g>

  <!-- UPCOMING EVENTS -->
  <g id="home-upcoming">
    <rect x="0" y="1214" width="1440" height="502" fill="#FFFFFF"/>
    <line x1="0" y1="1214" x2="1440" y2="1214" stroke="#E2E8F0" stroke-width="1"/>
    <text x="80" y="1264" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="26" font-weight="700" fill="#0F172A">Upcoming Events</text>
    <text x="80" y="1288" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" fill="#64748B">Discover what's happening next across your favorite interests</text>
    <rect x="1152" y="1248" width="208" height="36" rx="8" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.2"/>
    <text x="1256" y="1271" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#7C3AED">View All Upcoming Events →</text>

    
      <rect x="80" y="1308" width="107.6" height="28" rx="8" fill="#7C3AED" stroke="#7C3AED" stroke-width="1"/>
      <text x="133.8" y="1326" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#FFFFFF">All Upcoming</text>
    
      <rect x="197.6" y="1308" width="60" height="28" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="227.6" y="1326" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#475569">Music</text>
    
      <rect x="267.6" y="1308" width="94" height="28" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="314.6" y="1326" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#475569">Technology</text>
    
      <rect x="371.6" y="1308" width="66.8" height="28" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="405" y="1326" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#475569">Sports</text>
    
      <rect x="448.40000000000003" y="1308" width="114.39999999999999" height="28" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="505.6" y="1326" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#475569">Arts &amp; Design</text>
    
      <rect x="572.8000000000001" y="1308" width="107.6" height="28" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="626.6" y="1326" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#475569">Food &amp; Drink</text>
    
      <rect x="690.4000000000001" y="1308" width="80.4" height="28" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="730.6000000000001" y="1326" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#475569">Business</text>
    
      <rect x="780.8000000000001" y="1308" width="87.19999999999999" height="28" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="824.4000000000001" y="1326" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#475569">Workshops</text>
    
    <line x1="80" y1="1344" x2="1360" y2="1344" stroke="#F1F5F9" stroke-width="1.2"/>

    <g transform="translate(80, 1360)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#home-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="116.5" height="22" rx="11" fill="#7C3AED"/>
    <text x="70.25" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Physical · ₹799</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.9 (15)</text>

    <rect x="12" y="118" width="89.8" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 52 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 Jun 08, 2026   •   🕒 7:00 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Midnight Indie Sessions Vol. 4</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 AntiSocial, Lower Parel</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by Verve Sound</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="49" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="42.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Music</text>
    
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
    <g transform="translate(516, 1360)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#home-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="129.1" height="22" rx="11" fill="#7C3AED"/>
    <text x="76.55" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Physical · ₹2,499</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 5.0 (11)</text>

    <rect x="12" y="118" width="89.8" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 94 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 Jun 14, 2026   •   🕒 9:00 AM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Full-Stack Cloud Builders Conf</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 HICC, Hyderabad</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by CloudNative India</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="80" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="58" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Technology</text>
    <rect x="104" y="293" width="67.6" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="137.8" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Business</text>
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
    <g transform="translate(952, 1360)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#home-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="116.5" height="22" rx="11" fill="#7C3AED"/>
    <text x="70.25" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Physical · ₹499</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.6 (22)</text>

    <rect x="12" y="118" width="89.8" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 61 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 Jun 20, 2026   •   🕒 11:00 AM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Artisan Coffee &amp; Roastery Tasting</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Indiranagar, Bengaluru</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by Third Wave Collective</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="92.4" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="64.2" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Food &amp; Drink</text>
    
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
  </g>

  <!-- STAY UPDATED NEWSLETTER -->
  <g id="home-newsletter">
    <rect x="0" y="1716" width="1440" height="194" fill="url(#home-brandGrad)"/>
    <rect x="340" y="1742" width="760" height="142" rx="16" fill="#0F172A" fill-opacity="0.22" stroke="#FFFFFF" stroke-opacity="0.25" stroke-width="1.2"/>
    <text x="720" y="1778" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">Stay Updated</text>
    <text x="720" y="1802" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" fill="#F8FAFC" fill-opacity="0.9">Get the latest event announcements and exclusive tickets delivered to your inbox</text>
    <rect x="482" y="1822" width="330" height="38" rx="8" fill="#FFFFFF"/>
    <text x="498" y="1845" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" fill="#94A3B8">Enter your email</text>
    <rect x="824" y="1822" width="134" height="38" rx="8" fill="#FFFFFF"/>
    <text x="891" y="1845" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#7C3AED">Subscribe</text>
  </g>

  <!-- PLATFORM STATS -->
  <g id="home-stats">
    <rect x="0" y="1910" width="1440" height="110" fill="#FFFFFF"/>
    <line x1="0" y1="1910" x2="1440" y2="1910" stroke="#E2E8F0" stroke-width="1"/>
    
      <text x="300" y="1962" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="30" font-weight="800" fill="#7C3AED">250+</text>
      <text x="300" y="1986" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="500" fill="#64748B">Events Hosted</text>
    
      <text x="580" y="1962" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="30" font-weight="800" fill="#7C3AED">18.5K+</text>
      <text x="580" y="1986" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="500" fill="#64748B">Happy Attendees</text>
    
      <text x="860" y="1962" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="30" font-weight="800" fill="#7C3AED">85+</text>
      <text x="860" y="1986" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="500" fill="#64748B">Event Organizers</text>
    
      <text x="1140" y="1962" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="30" font-weight="800" fill="#7C3AED">32</text>
      <text x="1140" y="1986" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="500" fill="#64748B">Cities Covered</text>
    
  </g>

  <g id="home-footer">
    <rect x="0" y="2020" width="1440" height="170" fill="#115E59"/>
    <line x1="0" y1="2020" x2="1440" y2="2020" stroke="#0F766E" stroke-width="1.5"/>
    <g transform="translate(80, 2046)">
    <rect width="28" height="28" rx="7" fill="#FFFFFF"/>
    <g transform="scale(1.1666666666666667)" fill="none" stroke="#115E59" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="118" y="2065" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="17" font-weight="700" fill="#FFFFFF">Frontrow</text>
    <text x="80" y="2092" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#CCFBF1">Your pass to the rooms where culture happens.</text>

    <rect x="420" y="2042" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="2060" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Quick Links:</text>
    <text x="512" y="2060" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">Home   |   Events   |   Categories   |   My Bookings   |   Organizer Application</text>

    <rect x="420" y="2076" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="2094" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Project &amp; About:</text>
    <text x="536" y="2094" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">About Project   |   Features   |   Architecture   |   GitHub Repo</text>

    <rect x="420" y="2110" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="2128" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Support:</text>
    <text x="490" y="2128" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">FAQ   |   Contact Support</text>
    <text x="1045" y="2128" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Legal:</text>
    <text x="1087" y="2128" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">Privacy Policy   |   Terms of Service   |   Refund Policy</text>

    <line x1="80" y1="2152" x2="1360" y2="2152" stroke="#0F766E" stroke-width="1"/>
    <text x="80" y="2173" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#99F6E4">© 2026 Frontrow. All rights reserved.</text>
    <text x="1360" y="2173" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#CCFBF1">Crafted with passion by <tspan font-weight="600" fill="#FFFFFF">Nilesh Somani</tspan></text>
  </g>
</svg>
```

</details>

---

## 2. Event Discovery (`Events.jsx`)

- **Route / Component:** `/events/*` (`Events.jsx`)
- **Rendered High-Res PNG:** [`docs/assets/wireframe-event-discovery.png`](assets/wireframe-event-discovery.png) (2880 × 2900 px @2x)

![2. Event Discovery (`Events.jsx`)](assets/wireframe-event-discovery.png)

### Component & Grid Mapping

| Section | React Component / Layout Grid | Key UI Elements |
| :--- | :--- | :--- |
| Header & Role Toggle | `Events.jsx` (`flex-col md:flex-row justify-between`) | `Discover Upcoming Events` heading + role-specific `View My Events` / `All Events (Admin Mode)` pill |
| Search & Discovery Bar | `Events.jsx` (`flex-col lg:flex-row` + `border-t` sub-row) | `SearchInput`, `Sort` dropdown (`Soonest First`), `Filters (2)` badge toggle, `Apply Filters`, `Clear all` |
| Scope & Category Pills | `Events.jsx` (`inline-flex` segmented control + chip bar) | `Upcoming | All Events` segmented control + scrollable `Categories` chips |
| Collapsible Filters & Pills | `Events.jsx` (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`) | `Tags Filter`, `Location / City`, `From Date`, `To Date` + dismissible Active Filter pills (`Music ×`, `Location: Bengaluru ×`) |
| Toolbar, Grid & Pagination | `Events.jsx` (`lg:grid-cols-3` + pagination bar) | `24 events found`, Grid/List view toggle, 6 `EventGridCard` items (2×3), `← Previous | Page 1 of 3 | Next →`, `Footer` |

<details>
<summary>View Clean Architectural SVG Source (1440 × 1450)</summary>

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 1450" width="1440" height="1450">
  
  <defs>
    <linearGradient id="disc-brandGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <linearGradient id="disc-indigoGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#9333EA"/>
    </linearGradient>
    <linearGradient id="disc-heroBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="disc-passBanner" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#3B0764"/>
      <stop offset="55%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <filter id="disc-shadow" x="-4%" y="-4%" width="108%" height="112%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0F172A" flood-opacity="0.06"/>
    </filter>
    <filter id="disc-shadowLg" x="-6%" y="-6%" width="112%" height="118%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0F172A" flood-opacity="0.16"/>
    </filter>
  </defs>
  <rect width="1440" height="1450" fill="#F8FAFC"/>
  <g id="disc-navbar">
    <rect x="0" y="0" width="1440" height="64" fill="#FFFFFF"/>
    <line x1="0" y1="64" x2="1440" y2="64" stroke="#E2E8F0" stroke-width="1.2"/>
    <g transform="translate(80, 17)">
    <rect width="30" height="30" rx="8" fill="url(#disc-brandGrad)"/>
    <g transform="scale(1.25)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="120" y="37" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#0F172A" letter-spacing="-0.3">Frontrow</text>
    <text x="567.8" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Home</text><rect x="608.6" y="16" width="72.4" height="32" rx="6" fill="#F5F3FF"/><text x="644.8000000000001" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#7C3AED">Events</text><text x="744" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Categories</text><text x="854.3" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Dashboard</text>
    
      <circle cx="1295" cy="32" r="15" fill="#EDE9FE" stroke="#C4B5FD" stroke-width="1"/>
      <text x="1295" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#7C3AED">A</text>
      <text x="1316" y="36" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#1E293B">Aarav</text>
      <circle cx="1262" cy="32" r="13" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <path d="M 1259 34 h 6 l -1 -4 a 2 2 0 0 0 -4 0 z" fill="#64748B"/>
      <circle cx="1270" cy="24" r="5.5" fill="#EF4444"/>
      <text x="1270" y="27" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8" font-weight="700" fill="#FFFFFF">3</text>
      <rect x="1160" y="17" width="82" height="30" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1201" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">EN · INR</text>
    
  </g>

  <!-- PAGE HEADER -->
  <g id="disc-header">
    <text x="80" y="114" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="28" font-weight="800" fill="#0F172A">Discover Upcoming Events</text>
    <text x="80" y="138" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" fill="#64748B">Explore upcoming experiences, workshops, sports tournaments, and concerts</text>

    <rect x="1194" y="96" width="166" height="36" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="1277" y="119" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#334155">View My Events</text>
  </g>

  <!-- SEARCH & DISCOVERY BAR -->
  <g id="disc-search-bar">
    <rect x="80" y="162" width="1280" height="124" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#disc-shadow)"/>
    <!-- SearchInput -->
    <rect x="98" y="178" width="606" height="40" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="114" y="202" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" fill="#64748B">🔍  Search by title, description, or artist...</text>

    <!-- Sort Select -->
    <rect x="716" y="178" width="210" height="40" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="730" y="202" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#334155">Sort: Soonest First</text>
    <text x="910" y="202" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">▾</text>

    <!-- Filters (2) Toggle -->
    <rect x="938" y="178" width="132" height="40" rx="8" fill="#F5F3FF" stroke="#C4B5FD" stroke-width="1.2"/>
    <text x="976" y="202" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#7C3AED">Filters</text>
    <circle cx="1018" cy="198" r="10" fill="#7C3AED"/>
    <text x="1018" y="202" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="700" fill="#FFFFFF">2</text>
    <text x="1046" y="202" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#7C3AED">▴</text>

    <!-- Apply Filters CTA -->
    <rect x="1082" y="178" width="144" height="40" rx="8" fill="#7C3AED"/>
    <text x="1146" y="202" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#FFFFFF">Apply Filters</text>
    <circle cx="1208" cy="198" r="4" fill="#FCD34D"/>

    <!-- Clear all -->
    <text x="1290" y="202" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#7C3AED">Clear all</text>

    <line x1="98" y1="232" x2="1342" y2="232" stroke="#F1F5F9" stroke-width="1.2"/>

    <!-- Segmented Toggle: Upcoming | All Events -->
    <rect x="98" y="242" width="166" height="32" rx="8" fill="#F1F5F9" stroke="#E2E8F0" stroke-width="1"/>
    <rect x="102" y="245" width="78" height="26" rx="6" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="0.8"/>
    <text x="141" y="262" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="700" fill="#7C3AED">Upcoming</text>
    <text x="221" y="262" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#64748B">All Events</text>

    <text x="280" y="263" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#64748B" letter-spacing="0.5">CATEGORIES:</text>
    
      <rect x="368" y="246" width="43.8" height="26" rx="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="389.9" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#334155">All</text>
    
      <rect x="419.8" y="246" width="57" height="26" rx="13" fill="#7C3AED" stroke="#7C3AED" stroke-width="1"/>
      <text x="448.3" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#FFFFFF">Music</text>
    
      <rect x="484.8" y="246" width="90" height="26" rx="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="529.8" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#334155">Technology</text>
    
      <rect x="582.8" y="246" width="63.599999999999994" height="26" rx="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="614.5999999999999" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#334155">Sports</text>
    
      <rect x="654.4" y="246" width="109.8" height="26" rx="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="709.3" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#334155">Arts &amp; Design</text>
    
      <rect x="772.1999999999999" y="246" width="103.19999999999999" height="26" rx="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="823.8" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#334155">Food &amp; Drink</text>
    
      <rect x="883.3999999999999" y="246" width="76.8" height="26" rx="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="921.7999999999998" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#334155">Business</text>
    
      <rect x="968.1999999999998" y="246" width="83.4" height="26" rx="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1009.8999999999999" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#334155">Workshops</text>
    
      <rect x="1059.6" y="246" width="96.6" height="26" rx="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1107.8999999999999" y="263" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#334155">Photography</text>
    
  </g>

  <!-- COLLAPSIBLE 4-COL FILTERS PANEL -->
  <g id="disc-collapsible-filters">
    <rect x="80" y="298" width="1280" height="86" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#disc-shadow)"/>
    <g transform="translate(98, 314)">
      <text x="0" y="12" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">Tags Filter</text>
      <rect x="0" y="18" width="294" height="36" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="12" y="40" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#475569">All Tags</text>
      <text x="276" y="40" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">▾</text>

      <text x="316" y="12" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">Location / City</text>
      <rect x="316" y="18" width="294" height="36" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="328" y="40" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#0F172A">Bengaluru</text>

      <text x="632" y="12" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">From Date</text>
      <rect x="632" y="18" width="294" height="36" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="644" y="40" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#94A3B8">📅 Start date</text>

      <text x="948" y="12" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">To Date</text>
      <rect x="948" y="18" width="296" height="36" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="960" y="40" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#94A3B8">📅 End date</text>
    </g>
  </g>

  <!-- ACTIVE FILTER PILLS -->
  <g id="disc-active-pills">
    <text x="80" y="418" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#64748B">Active filters:</text>
    <rect x="166" y="400" width="82" height="26" rx="13" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
    <text x="200" y="417" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Music</text>
    <text x="234" y="417" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#7C3AED">×</text>

    <rect x="258" y="400" width="154" height="26" rx="13" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
    <text x="326" y="417" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Location: Bengaluru</text>
    <text x="398" y="417" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#7C3AED">×</text>
  </g>

  <!-- RESULTS TOOLBAR -->
  <g id="disc-toolbar">
    <text x="80" y="468" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="600" fill="#334155">24 events found</text>
    <rect x="1286" y="446" width="74" height="34" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <rect x="1291" y="450" width="30" height="26" rx="6" fill="#EDE9FE"/>
    <rect x="1299" y="456" width="6" height="6" rx="1" fill="#7C3AED"/>
    <rect x="1307" y="456" width="6" height="6" rx="1" fill="#7C3AED"/>
    <rect x="1299" y="464" width="6" height="6" rx="1" fill="#7C3AED"/>
    <rect x="1307" y="464" width="6" height="6" rx="1" fill="#7C3AED"/>

    <line x1="1332" y1="457" x2="1348" y2="457" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="1332" y1="463" x2="1348" y2="463" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="1332" y1="469" x2="1348" y2="469" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
  </g>

  <!-- 3-COL EVENT GRID (2 ROWS) -->
  <g id="disc-grid">
    <g transform="translate(80, 494)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#disc-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="129.1" height="22" rx="11" fill="#7C3AED"/>
    <text x="76.55" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Physical · ₹1,499</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.9 (42)</text>

    <rect x="12" y="118" width="95.6" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 128 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 May 18, 2026   •   🕒 6:00 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Sonic Horizon Music &amp; Tech Fest</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Palace Grounds, Bengaluru</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by Apex Live Events</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="49" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="42.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Music</text>
    <rect x="73" y="293" width="80" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="113" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Technology</text>
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
    <g transform="translate(516, 494)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#disc-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="116.5" height="22" rx="11" fill="#7C3AED"/>
    <text x="70.25" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Physical · ₹799</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.8 (19)</text>

    <rect x="12" y="118" width="89.8" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 64 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 May 22, 2026   •   🕒 7:30 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Synthwave &amp; Electronic Nights</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Indiranagar Club, Bengaluru</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by Pulse Collective</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="49" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="42.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Music</text>
    
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
    <g transform="translate(952, 494)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#disc-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="103.89999999999999" height="22" rx="11" fill="#7C3AED"/>
    <text x="63.949999999999996" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Hybrid · Free</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.7 (14)</text>

    <rect x="12" y="118" width="89.8" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 92 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 May 29, 2026   •   🕒 5:00 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Open Mic Acoustic Rooftop</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Koramangala, Bengaluru</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by Acoustic Guild</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="49" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="42.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Music</text>
    <rect x="73" y="293" width="73.80000000000001" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="109.9" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Community</text>
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>

    <g transform="translate(80, 844)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#disc-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="129.1" height="22" rx="11" fill="#7C3AED"/>
    <text x="76.55" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Physical · ₹1,999</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.9 (31)</text>

    <rect x="12" y="118" width="95.6" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 110 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 Jun 05, 2026   •   🕒 6:30 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Symphony Under The Stars</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Jayamahal Palace, Bengaluru</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by Philharmonic Arts</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="49" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="42.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Music</text>
    <rect x="73" y="293" width="98.60000000000001" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="122.30000000000001" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Arts &amp; Design</text>
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
    <g transform="translate(516, 844)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#disc-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="103.89999999999999" height="22" rx="11" fill="#7C3AED"/>
    <text x="63.949999999999996" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Online · ₹599</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.6 (11)</text>

    <rect x="12" y="118" width="89.8" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 47 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 Jun 11, 2026   •   🕒 8:00 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Electronic Beatmaking Masterclass</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Online via Zoom</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by AudioCraft Lab</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="49" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="42.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Music</text>
    <rect x="73" y="293" width="73.80000000000001" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="109.9" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Workshops</text>
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
    <g transform="translate(952, 844)">
    <rect width="408" height="328" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#disc-shadow)"/>
    <path d="M 1 12 Q 1 1 12 1 L 396 1 Q 407 1 407 12 L 407 148 L 1 148 Z" fill="#F1F5F9"/>
    <line x1="12" y1="12" x2="396" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="396" y1="12" x2="12" y2="136" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="186" y="60" width="36" height="28" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="198" cy="71" r="3" fill="#94A3B8"/>
    <path d="M 192 82 L 202 73 L 208 78 L 214 72 L 218 82 Z" fill="#CBD5E1"/>

    <rect x="12" y="12" width="129.1" height="22" rx="11" fill="#7C3AED"/>
    <text x="76.55" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#FFFFFF">Physical · ₹1,299</text>

    <circle cx="303.2" cy="23" r="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <path d="M 299.7 18.5 h 7 v 9 l -3.5 -2.5 l -3.5 2.5 z" fill="none" stroke="#64748B" stroke-width="1.2"/>
    <rect x="321.2" y="12" width="74.8" height="22" rx="11" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>
    <text x="358.6" y="26.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">★ 4.8 (27)</text>

    <rect x="12" y="118" width="89.8" height="20" rx="10" fill="#0F172A" fill-opacity="0.78"/>
    <text x="23" y="131.5" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#FFFFFF">● 85 bookings</text>

    <line x1="0" y1="148" x2="408" y2="148" stroke="#E2E8F0" stroke-width="1"/>

    <text x="18" y="172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#64748B">📅 Jun 19, 2026   •   🕒 7:00 PM</text>
    <text x="18" y="197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#0F172A">Jazz &amp; Blues Courtyard Live</text>
    <text x="18" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">📍 Whitefield, Bengaluru</text>
    <text x="18" y="240" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">by BlueNote South</text>

    <line x1="18" y1="282" x2="390" y2="282" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="18" y="293" width="49" height="21" rx="6" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="0.8"/>
    <text x="42.5" y="307" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Music</text>
    
    <text x="390" y="307.5" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">View Details →</text>
  </g>
  </g>

  <!-- PAGINATION -->
  <g id="disc-pagination">
    <rect x="546" y="1206" width="108" height="36" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="600" y="1229" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="500" fill="#94A3B8">← Previous</text>
    <text x="720" y="1229" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#334155">Page 1 of 3</text>
    <rect x="786" y="1206" width="94" height="36" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="833" y="1229" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#334155">Next →</text>
  </g>

  <g id="disc-footer">
    <rect x="0" y="1280" width="1440" height="170" fill="#115E59"/>
    <line x1="0" y1="1280" x2="1440" y2="1280" stroke="#0F766E" stroke-width="1.5"/>
    <g transform="translate(80, 1306)">
    <rect width="28" height="28" rx="7" fill="#FFFFFF"/>
    <g transform="scale(1.1666666666666667)" fill="none" stroke="#115E59" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="118" y="1325" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="17" font-weight="700" fill="#FFFFFF">Frontrow</text>
    <text x="80" y="1352" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#CCFBF1">Your pass to the rooms where culture happens.</text>

    <rect x="420" y="1302" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1320" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Quick Links:</text>
    <text x="512" y="1320" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">Home   |   Events   |   Categories   |   My Bookings   |   Organizer Application</text>

    <rect x="420" y="1336" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1354" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Project &amp; About:</text>
    <text x="536" y="1354" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">About Project   |   Features   |   Architecture   |   GitHub Repo</text>

    <rect x="420" y="1370" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1388" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Support:</text>
    <text x="490" y="1388" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">FAQ   |   Contact Support</text>
    <text x="1045" y="1388" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Legal:</text>
    <text x="1087" y="1388" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">Privacy Policy   |   Terms of Service   |   Refund Policy</text>

    <line x1="80" y1="1412" x2="1360" y2="1412" stroke="#0F766E" stroke-width="1"/>
    <text x="80" y="1433" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#99F6E4">© 2026 Frontrow. All rights reserved.</text>
    <text x="1360" y="1433" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#CCFBF1">Crafted with passion by <tspan font-weight="600" fill="#FFFFFF">Nilesh Somani</tspan></text>
  </g>
</svg>
```

</details>

---

## 3. Event Details & Checkout (`EventDetails.jsx` + `Booking.jsx`)

- **Route / Component:** `/events/:slug` & `/booking/:eventId`
- **Rendered High-Res PNG:** [`docs/assets/wireframe-event-details-checkout.png`](assets/wireframe-event-details-checkout.png) (3200 × 2300 px @2x)

![3. Event Details & Checkout (`EventDetails.jsx` + `Booking.jsx`)](assets/wireframe-event-details-checkout.png)

### Component & Grid Mapping

| Section | React Component / Layout Grid | Key UI Elements |
| :--- | :--- | :--- |
| Cover Hero & Breadcrumb | `EventDetails.jsx` (`h-64 lg:h-96` + `nav`) | Dark gradient cover scrim + `Home > Events > Title` breadcrumb |
| Event Details (2/3 Left) | `EventDetails.jsx` (`lg:col-span-2`) | Edition + Private badges, Title + `Translate` + `Save`, Date/Time/Location/Rating meta, `ABOUT | GALLERY | SCHEDULE | LOCATION | REVIEWS` tabs, Highlights, `Meet the Organizer`, `Event Policies`, Editions switcher |
| Sticky Booking (1/3 Right) | `EventDetails.jsx` (`lg:col-span-1 lg:sticky lg:top-24`) | `Ticket Type` dropdown, `− / +` Quantity stepper, `Total`, `Book Now` CTA, Trust card, `Share & Invite Guests` card |
| 4-Step Stepper & Checkout | `Booking.jsx` (`stepperItems` + `lg:col-span-2`) | `1 Tickets → 2 Details → 3 Payment → 4 Confirmation` stepper, Ticket Tier radio cards, Attendee & `Saved Address` selector, `Razorpay` vs `Stripe` gateway selector + method pills |
| Pass & Order Summary | `TicketPassCard.jsx` + `Booking.jsx` (`lg:col-span-1 sticky`) | Perforated two-part pass with QR stub + `Download PDF`, sticky `Order Summary` (Thumbnail, Ticket × Qty, Service Fee 10%, Tax 8%, Total, Trust badges) |

<details>
<summary>View Clean Architectural SVG Source (1600 × 1150)</summary>

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1150" width="1600" height="1150">
  
  <defs>
    <linearGradient id="det-brandGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <linearGradient id="det-indigoGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#9333EA"/>
    </linearGradient>
    <linearGradient id="det-heroBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="det-passBanner" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#3B0764"/>
      <stop offset="55%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <filter id="det-shadow" x="-4%" y="-4%" width="108%" height="112%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0F172A" flood-opacity="0.06"/>
    </filter>
    <filter id="det-shadowLg" x="-6%" y="-6%" width="112%" height="118%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0F172A" flood-opacity="0.16"/>
    </filter>
  </defs>
  <rect width="1600" height="1150" fill="#F8FAFC"/>

  <!-- TOP ARCHITECTURAL SHOWCASE BAR -->
  <rect x="0" y="0" width="1600" height="44" fill="#FFFFFF"/>
  <line x1="0" y1="44" x2="1600" y2="44" stroke="#E2E8F0" stroke-width="1.2"/>
  <text x="24" y="27" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#0F172A">ARCHITECTURAL FLOW — EVENT DETAILS &amp; 4-STEP CHECKOUT</text>
  <rect x="1280" y="10" width="296" height="24" rx="12" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
  <text x="1428" y="26" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#7C3AED">EventDetails.jsx  →  Booking.jsx  →  TicketPassCard</text>

  <!-- ==================== LEFT PANEL: EventDetails.jsx ==================== -->
  <g id="panel-event-details">
    <rect x="20" y="56" width="770" height="1074" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4" filter="url(#det-shadow)"/>
    <!-- Panel Label Header -->
    <path d="M 20 70 Q 20 56 34 56 L 776 56 Q 790 56 790 70 L 790 88 L 20 88 Z" fill="#F1F5F9"/>
    <line x1="20" y1="88" x2="790" y2="88" stroke="#E2E8F0" stroke-width="1"/>
    <text x="36" y="76" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">1. EventDetails.jsx</text>
    <rect x="652" y="62" width="122" height="20" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
    <text x="713" y="75.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#475569">/events/:slug</text>

    <g id="detL-navbar">
    <rect x="21" y="89" width="768" height="44" fill="#FFFFFF"/>
    <line x1="21" y1="133" x2="789" y2="133" stroke="#E2E8F0" stroke-width="1.2"/>
    <g transform="translate(39, 100)">
    <rect width="22" height="22" rx="6" fill="url(#detL-brandGrad)"/>
    <g transform="scale(0.9166666666666666)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="67" y="116" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A" letter-spacing="-0.3">Frontrow</text>
    <text x="190.4" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="500" fill="#475569">Home</text><rect x="217.8" y="99" width="55.2" height="24" rx="6" fill="#F5F3FF"/><text x="245.4" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Events</text><text x="319" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="500" fill="#475569">Categories</text><text x="401.9" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="500" fill="#475569">Dashboard</text>
    
      <circle cx="718" cy="111" r="11" fill="#EDE9FE" stroke="#C4B5FD" stroke-width="1"/>
      <text x="718" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="700" fill="#7C3AED">A</text>
      <text x="735" y="115" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#1E293B">Aarav</text>
      <circle cx="689" cy="111" r="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <path d="M 686 113 h 6 l -1 -4 a 2 2 0 0 0 -4 0 z" fill="#64748B"/>
      <circle cx="697" cy="103" r="5.5" fill="#EF4444"/>
      <text x="697" y="106" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8" font-weight="700" fill="#FFFFFF">3</text>
      <rect x="613" y="99" width="56" height="24" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="641" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="600" fill="#334155">EN · INR</text>
    
  </g>

    <!-- Cover Hero + Breadcrumb -->
    <rect x="21" y="133" width="768" height="128" fill="url(#det-heroBg)"/>
    <line x1="40" y1="148" x2="770" y2="246" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1" stroke-dasharray="5 5"/>
    <line x1="770" y1="148" x2="40" y2="246" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1" stroke-dasharray="5 5"/>
    <text x="40" y="156" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#E2E8F0">Home  ›  Events  ›  <tspan font-weight="700" fill="#FFFFFF">Sonic Horizon Music &amp; Tech Fest</tspan></text>
    <rect x="348" y="180" width="114" height="32" rx="8" fill="#0F172A" fill-opacity="0.55" stroke="#FFFFFF" stroke-opacity="0.25"/>
    <text x="405" y="200" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#E2E8F0">Cover Hero Banner</text>

    <!-- 2/3 Left Column (x=38..516, w=478) -->
    <g transform="translate(38, 276)">
      <!-- Edition + Private Badges -->
      <rect x="0" y="0" width="84" height="22" rx="11" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
      <text x="42" y="14.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">2nd Edition</text>
      <rect x="92" y="0" width="144" height="22" rx="11" fill="#FEF3C7" stroke="#FDE68A" stroke-width="1"/>
      <text x="164" y="14.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#92400E">Private Event • Invite Only</text>

      <!-- Title + Translate + Save -->
      <text x="0" y="48" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="19" font-weight="800" fill="#0F172A">Sonic Horizon Music &amp; Tech Fest</text>
      <rect x="334" y="30" width="72" height="26" rx="7" fill="#FFFFFF" stroke="#C4B5FD" stroke-width="1"/>
      <text x="370" y="47" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Translate</text>
      <rect x="414" y="30" width="64" height="26" rx="7" fill="#F5F3FF" stroke="#7C3AED" stroke-width="1"/>
      <text x="446" y="47" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">★ Saved</text>

      <!-- Meta Row -->
      <text x="0" y="76" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#475569">📅 May 18, 2026   •   🕒 6:00 PM <tspan fill="#7C3AED" font-weight="600">(IST)</tspan>   •   📍 Palace Grounds</text>
      <rect x="370" y="61" width="108" height="20" rx="10" fill="#FFFBEB" stroke="#FDE68A" stroke-width="1"/>
      <text x="424" y="74.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#92400E">★ 4.9 (42 reviews)</text>

      <!-- Tabs -->
      <line x1="0" y1="122" x2="478" y2="122" stroke="#E2E8F0" stroke-width="1.2"/>
      <text x="20" y="112" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#7C3AED">ABOUT</text>
      <line x1="0" y1="122" x2="46" y2="122" stroke="#7C3AED" stroke-width="2.4"/>
      <text x="86" y="112" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#64748B">GALLERY</text>
      <text x="160" y="112" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#64748B">SCHEDULE</text>
      <text x="238" y="112" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#64748B">LOCATION</text>
      <text x="314" y="112" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#64748B">REVIEWS</text>
      <rect x="344" y="99" width="24" height="16" rx="8" fill="#F1F5F9"/>
      <text x="356" y="111" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="700" fill="#475569">42</text>

      <!-- About & Highlights -->
      <text x="0" y="146" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">Experience an immersive evening uniting live electronic orchestras, interactive AI</text>
      <text x="0" y="164" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#475569">installations, and spatial sound stages under one roof in Bengaluru.</text>

      <text x="0" y="196" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">Highlights</text>
      <circle cx="8" cy="216" r="6.5" fill="#DCFCE7"/>
      <text x="8" y="220" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" font-weight="700" fill="#16A34A">✓</text>
      <text x="22" y="220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#334155">360° Spatial Audio Main Stage &amp; Live Synth Ensemble</text>

      <circle cx="8" cy="240" r="6.5" fill="#DCFCE7"/>
      <text x="8" y="244" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" font-weight="700" fill="#16A34A">✓</text>
      <text x="22" y="244" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#334155">VIP Backstage Lounge &amp; Curated Culinary Pavilions</text>

      <circle cx="8" cy="264" r="6.5" fill="#DCFCE7"/>
      <text x="8" y="268" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" font-weight="700" fill="#16A34A">✓</text>
      <text x="22" y="268" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#334155">Instant Encrypted QR Gate Pass &amp; Seamless Entry</text>

      <!-- Meet the Organizer Card -->
      <rect x="0" y="290" width="478" height="134" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="16" y="314" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">Meet the Organizer</text>
      <circle cx="34" cy="348" r="18" fill="#CCFBF1" stroke="#99F6E4" stroke-width="1.2"/>
      <text x="34" y="353" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="700" fill="#0F766E">A</text>
      <text x="62" y="346" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#0F172A">Apex Live Events</text>
      <text x="62" y="362" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#64748B">Verified Organizer • Bengaluru</text>
      <text x="16" y="388" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#475569">Producing flagship cultural concerts &amp; tech festivals across South Asia since 2019.</text>
      <text x="16" y="408" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#0D9488">Visit Website ↗</text>

      <!-- Event Policies Card -->
      <rect x="0" y="438" width="478" height="122" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="16" y="462" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">Event Policies</text>
      <text x="16" y="486" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#475569">• Refund: Full refund up to 48 hours before event start</text>
      <text x="16" y="506" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#475569">• Age Limit: 18+ (Valid government ID required at gate)</text>
      <text x="16" y="526" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#475569">• Entry: Present encrypted Frontrow QR pass at Gate A</text>

      <!-- Recurring Editions Switcher -->
      <rect x="0" y="574" width="478" height="64" rx="10" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="14" y="594" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="700" fill="#64748B">EVENT SERIES EDITIONS (2)</text>
      <rect x="14" y="604" width="136" height="24" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="82" y="620" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" fill="#475569">1st Edition • Nov 2025</text>
      <rect x="158" y="604" width="142" height="24" rx="6" fill="#7C3AED"/>
      <text x="229" y="620" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#FFFFFF">2nd Edition • May 2026</text>
    </g>

    <!-- 1/3 Right Sticky Sidebar (x=532..772, w=240) -->
    <g transform="translate(532, 276)">
      <!-- Sticky Booking Card -->
      <rect x="0" y="0" width="240" height="316" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#det-shadow)"/>
      <text x="16" y="28" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="700" fill="#0F172A">May 18, 2026 at 6:00 PM</text>
      <text x="16" y="45" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Viewer Timezone: Asia/Kolkata</text>
      <text x="16" y="62" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#64748B">Palace Grounds, Bengaluru</text>

      <text x="16" y="88" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="700" fill="#475569">TICKET TYPE</text>
      <rect x="16" y="96" width="208" height="34" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="26" y="117" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#0F172A">VIP Pass – ₹2,499</text>
      <text x="210" y="117" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">▾</text>

      <!-- Quantity Stepper -->
      <text x="16" y="158" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="700" fill="#475569">QUANTITY</text>
      <circle cx="152" cy="154" r="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="152" y="158" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="600" fill="#334155">−</text>
      <text x="181" y="159" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="700" fill="#0F172A">2</text>
      <circle cx="210" cy="154" r="13" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="210" y="158.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="600" fill="#334155">+</text>

      <line x1="16" y1="184" x2="224" y2="184" stroke="#E2E8F0" stroke-width="1"/>
      <text x="16" y="206" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">Total</text>
      <text x="224" y="206" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="800" fill="#7C3AED">₹4,998</text>
      <text x="16" y="224" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" fill="#64748B">Base: INR</text>
      <text x="224" y="224" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" fill="#64748B">18 left • Live Rate</text>

      <rect x="16" y="244" width="208" height="42" rx="9" fill="url(#det-brandGrad)"/>
      <text x="120" y="270" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#FFFFFF">Book Now</text>

      <!-- Trust Card -->
      <rect x="0" y="330" width="240" height="40" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="120" y="354" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="500" fill="#475569">Secure payment • Verified organizer</text>

      <!-- Share & Invite Guests Card -->
      <rect x="0" y="384" width="240" height="196" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="16" y="408" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Share Private Event</text>
      <rect x="16" y="420" width="208" height="34" rx="8" fill="#7C3AED"/>
      <text x="120" y="441" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#FFFFFF">✉  Invite Guests via Email</text>

      <circle cx="32" cy="478" r="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <text x="32" y="482" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#475569">f</text>
      <circle cx="66" cy="478" r="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <text x="66" y="482" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#475569">𝕏</text>
      <rect x="88" y="464" width="136" height="28" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="156" y="482" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#334155">🔗 Copy Link</text>

      <line x1="16" y1="506" x2="224" y2="506" stroke="#F1F5F9" stroke-width="1"/>
      <text x="16" y="524" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="700" fill="#334155">Invited Guests (2)</text>
      <text x="16" y="544" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">priya.s@example.com</text>
      <rect x="168" y="533" width="56" height="16" rx="8" fill="#DCFCE7"/>
      <text x="196" y="544" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" font-weight="700" fill="#15803D">Accepted</text>
      <text x="16" y="564" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">rohan.k@example.com</text>
      <rect x="168" y="553" width="56" height="16" rx="8" fill="#FEF3C7"/>
      <text x="196" y="564" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" font-weight="700" fill="#B45309">Pending</text>
    </g>
  </g>

  <!-- CONNECTOR ARROW -->
  <path d="M 792 540 L 808 540" stroke="#7C3AED" stroke-width="2.5" stroke-linecap="round"/>
  <polygon points="804,534 812,540 804,546" fill="#7C3AED"/>

  <!-- ==================== RIGHT PANEL: Booking.jsx ==================== -->
  <g id="panel-booking-checkout">
    <rect x="810" y="56" width="770" height="1074" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4" filter="url(#det-shadow)"/>
    <path d="M 810 70 Q 810 56 824 56 L 1566 56 Q 1580 56 1580 70 L 1580 88 L 810 88 Z" fill="#F1F5F9"/>
    <line x1="810" y1="88" x2="1580" y2="88" stroke="#E2E8F0" stroke-width="1"/>
    <text x="826" y="76" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">2. Booking.jsx — 4-Step Checkout &amp; Ticket Pass</text>
    <rect x="1428" y="62" width="136" height="20" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
    <text x="1496" y="75.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#475569">/booking/:eventId</text>

    <g id="detR-navbar">
    <rect x="811" y="89" width="768" height="44" fill="#FFFFFF"/>
    <line x1="811" y1="133" x2="1579" y2="133" stroke="#E2E8F0" stroke-width="1.2"/>
    <g transform="translate(829, 100)">
    <rect width="22" height="22" rx="6" fill="url(#detR-brandGrad)"/>
    <g transform="scale(0.9166666666666666)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="857" y="116" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A" letter-spacing="-0.3">Frontrow</text>
    <text x="980.4" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="500" fill="#475569">Home</text><rect x="1007.8" y="99" width="55.2" height="24" rx="6" fill="#F5F3FF"/><text x="1035.3999999999999" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#7C3AED">Events</text><text x="1109" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="500" fill="#475569">Categories</text><text x="1191.9" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="500" fill="#475569">Dashboard</text>
    
      <circle cx="1508" cy="111" r="11" fill="#EDE9FE" stroke="#C4B5FD" stroke-width="1"/>
      <text x="1508" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="700" fill="#7C3AED">A</text>
      <text x="1525" y="115" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#1E293B">Aarav</text>
      <circle cx="1479" cy="111" r="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <path d="M 1476 113 h 6 l -1 -4 a 2 2 0 0 0 -4 0 z" fill="#64748B"/>
      <circle cx="1487" cy="103" r="5.5" fill="#EF4444"/>
      <text x="1487" y="106" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8" font-weight="700" fill="#FFFFFF">3</text>
      <rect x="1403" y="99" width="56" height="24" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1431" y="115" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="600" fill="#334155">EN · INR</text>
    
  </g>

    <!-- 4-Step Horizontal Stepper -->
    <g transform="translate(866, 148)">
      <circle cx="24" cy="18" r="16" fill="#7C3AED"/>
      <text x="24" y="22.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#FFFFFF">1</text>
      <text x="48" y="22" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#7C3AED">Tickets</text>
      <line x1="100" y1="18" x2="178" y2="18" stroke="#7C3AED" stroke-width="2"/>

      <circle cx="196" cy="18" r="16" fill="#7C3AED"/>
      <text x="196" y="22.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#FFFFFF">2</text>
      <text x="220" y="22" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#7C3AED">Details</text>
      <line x1="270" y1="18" x2="348" y2="18" stroke="#7C3AED" stroke-width="2"/>

      <circle cx="366" cy="18" r="16" fill="#7C3AED"/>
      <text x="366" y="22.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#FFFFFF">3</text>
      <text x="390" y="22" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#7C3AED">Payment</text>
      <line x1="452" y1="18" x2="530" y2="18" stroke="#7C3AED" stroke-width="2"/>

      <circle cx="548" cy="18" r="16" fill="#7C3AED"/>
      <text x="548" y="22.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#FFFFFF">✓</text>
      <text x="572" y="22" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#7C3AED">Confirmation</text>
    </g>
    <line x1="828" y1="198" x2="1562" y2="198" stroke="#F1F5F9" stroke-width="1.2"/>

    <!-- Left 2/3 Checkout Steps Stack (x=828..1306, w=478) -->
    <g transform="translate(828, 212)">
      <!-- Step 1: Ticket Tier Selection -->
      <rect x="0" y="0" width="478" height="128" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="14" y="22" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">Step 1 · Select Tickets</text>
      <text x="464" y="22" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#64748B">Qty: [ − ]  2  [ + ]</text>

      <rect x="14" y="34" width="218" height="78" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="26" y="56" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">Early Bird Pass</text>
      <text x="26" y="74" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#64748B">42 remaining</text>
      <text x="26" y="96" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#7C3AED">₹1,299</text>
      <circle cx="212" cy="52" r="7" fill="none" stroke="#CBD5E1" stroke-width="1.5"/>

      <rect x="246" y="34" width="218" height="78" rx="8" fill="#F5F3FF" stroke="#7C3AED" stroke-width="1.8"/>
      <text x="258" y="56" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">VIP Pass</text>
      <text x="258" y="74" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#64748B">18 remaining</text>
      <text x="258" y="96" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#7C3AED">₹2,499</text>
      <circle cx="444" cy="52" r="7" fill="none" stroke="#7C3AED" stroke-width="1.8"/>
      <circle cx="444" cy="52" r="3.5" fill="#7C3AED"/>

      <!-- Step 2: Attendee Details & Saved Address -->
      <rect x="0" y="140" width="478" height="122" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="14" y="162" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">Step 2 · Attendee Information</text>
      <rect x="380" y="146" width="84" height="22" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="422" y="161" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#334155">✎ Edit Details</text>

      <rect x="14" y="174" width="450" height="74" rx="8" fill="#F5F3FF" fill-opacity="0.6" stroke="#DDD6FE" stroke-width="1"/>
      <text x="26" y="192" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="700" fill="#0F172A">Aarav Mehta  •  <tspan font-weight="500" fill="#475569">aarav.mehta@example.com  •  +91 98765 43210</tspan></text>
      <text x="26" y="212" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="700" fill="#64748B">SAVED ADDRESS</text>
      <rect x="26" y="218" width="426" height="22" rx="5" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="36" y="233" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#334155">Home [Default] — 42 MG Road, Indiranagar, Bengaluru 560038</text>
      <text x="438" y="233" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">▾</text>

      <!-- Step 3: Payment Gateway & Method Pills -->
      <rect x="0" y="274" width="478" height="154" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="14" y="296" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">Step 3 · Choose Payment Platform</text>

      <rect x="14" y="308" width="218" height="62" rx="8" fill="#F5F3FF" stroke="#7C3AED" stroke-width="1.6"/>
      <text x="26" y="328" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="700" fill="#0F172A">Razorpay (UPI / Cards)</text>
      <text x="26" y="346" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">Recommended for INR &amp; UPI</text>
      <circle cx="212" cy="324" r="6.5" fill="none" stroke="#7C3AED" stroke-width="1.6"/>
      <circle cx="212" cy="324" r="3.2" fill="#7C3AED"/>

      <rect x="246" y="308" width="218" height="62" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <text x="258" y="328" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="700" fill="#0F172A">Stripe (Global Cards)</text>
      <text x="258" y="346" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">Intl Cards, Apple/Google Pay</text>
      <circle cx="444" cy="324" r="6.5" fill="none" stroke="#CBD5E1" stroke-width="1.5"/>

      <text x="14" y="392" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="700" fill="#64748B">ENABLED PAYMENT METHODS:</text>
      <rect x="14" y="400" width="54" height="20" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <text x="41" y="413.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#334155">Cards</text>
      <rect x="74" y="400" width="44" height="20" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <text x="96" y="413.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#334155">UPI</text>
      <rect x="124" y="400" width="80" height="20" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <text x="164" y="413.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#334155">Netbanking</text>
      <rect x="210" y="400" width="60" height="20" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <text x="240" y="413.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#334155">Wallets</text>

      <!-- Step 4: Confirmed <TicketPassCard /> -->
      <rect x="0" y="440" width="478" height="398" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
      <circle cx="24" cy="464" r="11" fill="#DCFCE7"/>
      <text x="24" y="468" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#16A34A">✓</text>
      <text x="44" y="468" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#0F172A">Step 4 · Booking Confirmed! (&lt;TicketPassCard /&gt;)</text>

      <!-- Perforated Ticket Pass -->
      <g transform="translate(14, 486)">
        <rect x="0" y="0" width="450" height="292" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#det-shadow)"/>
        <!-- Left Ticket Main -->
        <path d="M 1 12 Q 1 1 12 1 L 310 1 L 310 74 L 1 74 Z" fill="url(#det-passBanner)"/>
        <text x="14" y="22" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="800" fill="#FFFFFF" letter-spacing="0.6">FRONTROW PASS</text>
        <rect x="174" y="10" width="56" height="16" rx="8" fill="#FCD34D" fill-opacity="0.25" stroke="#FDE68A" stroke-width="0.8"/>
        <text x="202" y="21" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="700" fill="#FEF3C7">VIP PASS</text>
        <rect x="236" y="10" width="62" height="16" rx="8" fill="#FFFFFF" fill-opacity="0.2"/>
        <text x="267" y="21" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="700" fill="#FFFFFF">CONFIRMED</text>
        <text x="14" y="54" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14.5" font-weight="800" fill="#FFFFFF">Sonic Horizon Music &amp; Tech Fest</text>

        <!-- Metadata Grid -->
        <text x="14" y="96" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="700" fill="#64748B">DATE &amp; TIME</text>
        <text x="14" y="112" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#0F172A">May 18, 2026</text>
        <text x="14" y="126" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">6:00 PM IST</text>

        <text x="116" y="96" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="700" fill="#64748B">VENUE</text>
        <text x="116" y="112" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#0F172A">Palace Grounds</text>
        <text x="116" y="126" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">Present QR at gate</text>

        <text x="220" y="96" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="700" fill="#64748B">ADMISSION</text>
        <text x="220" y="112" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#0F172A">2 × VIP Pass</text>
        <text x="220" y="126" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#7C3AED">₹5,897.64</text>

        <rect x="14" y="144" width="282" height="62" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
        <text x="24" y="162" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="700" fill="#64748B">TICKET HOLDER</text>
        <text x="24" y="178" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#0F172A">Aarav Mehta</text>
        <text x="24" y="194" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" fill="#64748B">aarav.mehta@example.com</text>

        <text x="176" y="162" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="700" fill="#64748B">TICKET SERIAL</text>
        <text x="176" y="178" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">EH-8F92A1</text>
        <text x="176" y="194" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" fill="#64748B">ID: 6791b4c2e8</text>

        <!-- Micro-barcode footer strip -->
        <rect x="1" y="256" width="309" height="35" fill="#F8FAFC"/>
        <line x1="1" y1="256" x2="310" y2="256" stroke="#E2E8F0" stroke-width="1"/>
        <rect x="14" y="266" width="3" height="14" fill="#334155"/>
        <rect x="19" y="266" width="1.5" height="14" fill="#334155"/>
        <rect x="23" y="266" width="4" height="14" fill="#334155"/>
        <rect x="29" y="266" width="2" height="14" fill="#334155"/>
        <rect x="33" y="266" width="1.5" height="14" fill="#334155"/>
        <rect x="37" y="266" width="3" height="14" fill="#334155"/>
        <rect x="42" y="266" width="2" height="14" fill="#334155"/>
        <rect x="46" y="266" width="4" height="14" fill="#334155"/>
        <text x="64" y="277" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="600" fill="#475569">AES-256-GCM Encrypted Entry Pass</text>

        <!-- Perforation Line + Notches -->
        <line x1="310" y1="10" x2="310" y2="282" stroke="#CBD5E1" stroke-width="1.8" stroke-dasharray="5 4"/>
        <circle cx="310" cy="0" r="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
        <circle cx="310" cy="292" r="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>

        <!-- Right Tear-Off QR Stub -->
        <path d="M 311 1 L 438 1 Q 449 1 449 12 L 449 280 Q 449 291 438 291 L 311 291 Z" fill="#FAF5FF"/>
        <rect x="346" y="14" width="68" height="20" rx="10" fill="#7C3AED"/>
        <text x="380" y="28" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="800" fill="#FFFFFF">ADMIT 2</text>
        <text x="380" y="50" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#0F172A">VIP Pass</text>

        <rect x="338" y="60" width="84" height="96" rx="10" fill="#FFFFFF" stroke="#DDD6FE" stroke-width="1.5"/>
        <rect x="348.0" y="68.0" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="355.1" y="68.0" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="362.2" y="68.0" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="376.4" y="68.0" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="390.7" y="68.0" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="397.8" y="68.0" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="404.9" y="68.0" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="348.0" y="75.1" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="362.2" y="75.1" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="383.6" y="75.1" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="390.7" y="75.1" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="404.9" y="75.1" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="348.0" y="82.2" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="355.1" y="82.2" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="362.2" y="82.2" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="376.4" y="82.2" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="390.7" y="82.2" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="397.8" y="82.2" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="404.9" y="82.2" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="369.3" y="89.3" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="383.6" y="89.3" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="348.0" y="96.4" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="362.2" y="96.4" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="369.3" y="96.4" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="376.4" y="96.4" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="390.7" y="96.4" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="404.9" y="96.4" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="355.1" y="103.6" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="376.4" y="103.6" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="383.6" y="103.6" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="397.8" y="103.6" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="348.0" y="110.7" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="355.1" y="110.7" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="362.2" y="110.7" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="376.4" y="110.7" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="390.7" y="110.7" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="404.9" y="110.7" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="348.0" y="117.8" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="362.2" y="117.8" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="383.6" y="117.8" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="397.8" y="117.8" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="348.0" y="124.9" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="355.1" y="124.9" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="362.2" y="124.9" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="376.4" y="124.9" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="383.6" y="124.9" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="390.7" y="124.9" width="6.6" height="6.6" rx="1" fill="#0F172A"/><rect x="404.9" y="124.9" width="6.6" height="6.6" rx="1" fill="#0F172A"/>
        <text x="380" y="147" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="700" fill="#7C3AED">ENCRYPTED GATE QR</text>

        <text x="380" y="182" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">EH-8F92A1</text>
        <rect x="326" y="196" width="108" height="26" rx="6" fill="#FFFFFF" stroke="#DDD6FE" stroke-width="1"/>
        <text x="380" y="213" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="600" fill="#7C3AED">Copy QR Token</text>
        <rect x="326" y="232" width="108" height="30" rx="7" fill="url(#det-brandGrad)"/>
        <text x="380" y="251" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="700" fill="#FFFFFF">⬇ Download PDF</text>
      </g>

      <!-- Bottom Download PDF & My Bookings Strip -->
      <rect x="14" y="794" width="218" height="32" rx="8" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.5"/>
      <text x="123" y="814" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">⬇ Download Ticket (PDF)</text>
      <rect x="246" y="794" width="218" height="32" rx="8" fill="url(#det-brandGrad)"/>
      <text x="355" y="814" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#FFFFFF">Go to My Bookings</text>
    </g>

    <!-- Right 1/3 Sticky Order Summary (x=1322..1562, w=240) -->
    <g transform="translate(1322, 212)">
      <rect x="0" y="0" width="240" height="340" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#det-shadow)"/>
      <text x="16" y="28" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14.5" font-weight="700" fill="#0F172A">Order Summary</text>

      <!-- Event Thumbnail + Meta -->
      <rect x="16" y="44" width="52" height="52" rx="8" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1"/>
      <line x1="22" y1="50" x2="62" y2="90" stroke="#CBD5E1" stroke-width="1"/>
      <line x1="62" y1="50" x2="22" y2="90" stroke="#CBD5E1" stroke-width="1"/>
      <text x="78" y="58" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">Sonic Horizon Fest</text>
      <text x="78" y="75" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#64748B">May 18 • 6:00 PM IST</text>
      <text x="78" y="91" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#64748B">Palace Grounds</text>

      <line x1="16" y1="112" x2="224" y2="112" stroke="#E2E8F0" stroke-width="1"/>

      <text x="16" y="136" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#475569">VIP Pass × 2</text>
      <text x="224" y="136" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#0F172A">₹4,998.00</text>

      <text x="16" y="160" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#64748B">Service Fee (10%)</text>
      <text x="224" y="160" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#0F172A">₹499.80</text>

      <text x="16" y="184" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" fill="#64748B">Tax (8%)</text>
      <text x="224" y="184" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#0F172A">₹399.84</text>

      <line x1="16" y1="204" x2="224" y2="204" stroke="#E2E8F0" stroke-width="1"/>

      <text x="16" y="232" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#0F172A">Total</text>
      <text x="224" y="232" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="800" fill="#7C3AED">₹5,897.64</text>

      <rect x="16" y="256" width="208" height="64" rx="8" fill="#F0FDF4" stroke="#BBF7D0" stroke-width="1"/>
      <text x="120" y="280" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#15803D">🛡 Secure   •   ↺ Refundable</text>
      <text x="120" y="302" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#15803D">✓ Verified Event &amp; Organizer</text>
    </g>
  </g>
</svg>
```

</details>

---

## 4. Organizer Dashboard (`OrganizerDashboard.jsx`)

- **Route / Component:** `/dashboard` (Organizer role)
- **Rendered High-Res PNG:** [`docs/assets/wireframe-organizer-dashboard.png`](assets/wireframe-organizer-dashboard.png) (2880 × 3200 px @2x)

![4. Organizer Dashboard (`OrganizerDashboard.jsx`)](assets/wireframe-organizer-dashboard.png)

### Component & Grid Mapping

| Section | React Component / Layout Grid | Key UI Elements |
| :--- | :--- | :--- |
| Header & Lock Notice | `OrganizerDashboard.jsx` (`flex-row justify-between` + alert) | `Organizer Dashboard` + `+ Create Event` CTA; 10-day Profile Completion / Lock notice bar (`Complete Profile Now`) |
| 4-Col KPI Cards | `OrganizerDashboard.jsx` (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`) | `Total Events`, `Total Attendees`, `Total Revenue`, `Approved Events` |
| Row 1 (2/3 + 1/3) | `OrganizerDashboard.jsx` (`lg:grid-cols-3`) | `Quick Actions` 5-tile strip (`Create Event`, `Attendees`, `Verify Tickets`, `Analytics`, `Settings`) + `Organizer Profile` card |
| Row 1.5 (7/12 + 5/12) | `OrganizerDashboard.jsx` (`lg:grid-cols-12`) | `Event Revenue Breakdown` horizontal bar chart (`7/12`) + `Events & Attendance Mix` donut & `Confirmed | Checked In | Cancelled` stats (`5/12`) |
| My Events & Row 3 Feeds | `OrganizerDashboard.jsx` (full-width list + `lg:grid-cols-2`) | Full-width `My Events` rows (Title, Date, Attendees, Revenue, Approval pill, `View | Edit / Approved • Locked | Delete`) + `Recent Attendees` (`1/2`) & `Recent Activity` (`Last 30 days • Max 30`) (`1/2`) + `Footer` |

<details>
<summary>View Clean Architectural SVG Source (1440 × 1600)</summary>

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 1600" width="1440" height="1600">
  
  <defs>
    <linearGradient id="org-brandGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <linearGradient id="org-indigoGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#9333EA"/>
    </linearGradient>
    <linearGradient id="org-heroBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="org-passBanner" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#3B0764"/>
      <stop offset="55%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <filter id="org-shadow" x="-4%" y="-4%" width="108%" height="112%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0F172A" flood-opacity="0.06"/>
    </filter>
    <filter id="org-shadowLg" x="-6%" y="-6%" width="112%" height="118%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0F172A" flood-opacity="0.16"/>
    </filter>
  </defs>
  <rect width="1440" height="1600" fill="#F8FAFC"/>
  <g id="org-navbar">
    <rect x="0" y="0" width="1440" height="64" fill="#FFFFFF"/>
    <line x1="0" y1="64" x2="1440" y2="64" stroke="#E2E8F0" stroke-width="1.2"/>
    <g transform="translate(80, 17)">
    <rect width="30" height="30" rx="8" fill="url(#org-brandGrad)"/>
    <g transform="scale(1.25)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="120" y="37" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#0F172A" letter-spacing="-0.3">Frontrow</text>
    <text x="530.8" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Home</text><text x="607.8000000000001" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Events</text><text x="707" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Categories</text><rect x="770" y="16" width="168.6" height="32" rx="6" fill="#F5F3FF"/><text x="854.3" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#7C3AED">Organizer Dashboard</text>
    
      <circle cx="1295" cy="32" r="15" fill="#EDE9FE" stroke="#C4B5FD" stroke-width="1"/>
      <text x="1295" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#7C3AED">A</text>
      <text x="1316" y="36" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#1E293B">Apex</text>
      <circle cx="1262" cy="32" r="13" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <path d="M 1259 34 h 6 l -1 -4 a 2 2 0 0 0 -4 0 z" fill="#64748B"/>
      <circle cx="1270" cy="24" r="5.5" fill="#EF4444"/>
      <text x="1270" y="27" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8" font-weight="700" fill="#FFFFFF">3</text>
      <rect x="1160" y="17" width="82" height="30" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1201" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">EN · INR</text>
    
  </g>

  <!-- HEADER -->
  <g id="org-header">
    <text x="80" y="112" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="28" font-weight="800" fill="#0F172A">Organizer Dashboard</text>
    <text x="80" y="136" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" fill="#64748B">Manage your events, monitor ticket sales, and track attendee growth</text>
    <rect x="1194" y="94" width="166" height="40" rx="9" fill="url(#org-brandGrad)"/>
    <text x="1277" y="119" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#FFFFFF">+ Create Event</text>
  </g>

  <!-- 10-DAY COMPLETION / LOCK NOTICE BAR -->
  <g id="org-lock-notice">
    <rect x="80" y="156" width="1280" height="64" rx="12" fill="#FFFBEB" stroke="#FDE68A" stroke-width="1.2"/>
    <circle cx="108" cy="188" r="12" fill="#FEF3C7" stroke="#F59E0B" stroke-width="1.2"/>
    <text x="108" y="192" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#B45309">⏱</text>
    <text x="132" y="182" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#78350F">Complete &amp; Approve Organizer Profile — 6 Days Remaining</text>
    <text x="132" y="202" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#92400E">Complete your organization details before May 25, 2026 and receive approval to avoid guest-only restriction.</text>
    <rect x="1172" y="172" width="168" height="32" rx="8" fill="#D97706"/>
    <text x="1256" y="192" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#FFFFFF">Complete Profile Now</text>
  </g>

  <!-- 4-COL KPI CARDS -->
  <g id="org-kpis">
      <rect x="80" y="238" width="305" height="88" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
      <rect x="98" y="260" width="44" height="44" rx="10" fill="#DBEAFE"/>
      <text x="120" y="288" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#2563EB">▤</text>
      <text x="156" y="274" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Total Events</text>
      <text x="156" y="302" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="22" font-weight="800" fill="#0F172A">12</text>
    
      <rect x="405" y="238" width="305" height="88" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
      <rect x="423" y="260" width="44" height="44" rx="10" fill="#DCFCE7"/>
      <text x="445" y="288" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#16A34A">☺</text>
      <text x="481" y="274" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Total Attendees</text>
      <text x="481" y="302" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="22" font-weight="800" fill="#0F172A">846</text>
    
      <rect x="730" y="238" width="305" height="88" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
      <rect x="748" y="260" width="44" height="44" rx="10" fill="#EDE9FE"/>
      <text x="770" y="288" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#7C3AED">₹</text>
      <text x="806" y="274" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Total Revenue</text>
      <text x="806" y="302" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="22" font-weight="800" fill="#0F172A">₹14,82,500</text>
    
      <rect x="1055" y="238" width="305" height="88" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
      <rect x="1073" y="260" width="44" height="44" rx="10" fill="#D1FAE5"/>
      <text x="1095" y="288" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#059669">✓</text>
      <text x="1131" y="274" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Approved Events</text>
      <text x="1131" y="302" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="22" font-weight="800" fill="#0F172A">9</text>
    </g>

  <!-- ROW 1: 2/3 QUICK ACTIONS (5 TILES) + 1/3 ORGANIZER PROFILE -->
  <g id="org-row1">
    <rect x="80" y="346" width="856" height="160" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
    <text x="104" y="378" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#0F172A">Quick Actions</text>
    
      <rect x="102" y="400" width="151.2" height="82" rx="12" fill="#F5F3FF" stroke="#E2E8F0" stroke-width="1"/>
      <text x="177.6" y="434" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="20" font-weight="700" fill="#7C3AED">+</text>
      <text x="177.6" y="462" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#7C3AED">Create Event</text>
    
      <rect x="267.2" y="400" width="151.2" height="82" rx="12" fill="#F0FDF4" stroke="#E2E8F0" stroke-width="1"/>
      <text x="342.79999999999995" y="434" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="20" font-weight="700" fill="#15803D">☺</text>
      <text x="342.79999999999995" y="462" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#15803D">Attendees</text>
    
      <rect x="432.4" y="400" width="151.2" height="82" rx="12" fill="#FDF2F8" stroke="#E2E8F0" stroke-width="1"/>
      <text x="508" y="434" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="20" font-weight="700" fill="#BE185D">⌖</text>
      <text x="508" y="462" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#BE185D">Verify Tickets</text>
    
      <rect x="597.5999999999999" y="400" width="151.2" height="82" rx="12" fill="#EFF6FF" stroke="#E2E8F0" stroke-width="1"/>
      <text x="673.1999999999999" y="434" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="20" font-weight="700" fill="#1D4ED8">▮</text>
      <text x="673.1999999999999" y="462" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#1D4ED8">Analytics</text>
    
      <rect x="762.8" y="400" width="151.2" height="82" rx="12" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
      <text x="838.4" y="434" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="20" font-weight="700" fill="#334155">⚙</text>
      <text x="838.4" y="462" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#334155">Settings</text>
    

    <rect x="960" y="346" width="400" height="160" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
    <text x="984" y="376" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15.5" font-weight="700" fill="#0F172A">Organizer Profile</text>
    <circle cx="1006" cy="414" r="20" fill="url(#org-brandGrad)"/>
    <text x="1006" y="420" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">A</text>
    <text x="1038" y="408" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">Apex Live Events</text>
    <text x="1038" y="426" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">events@apexlive.in</text>
    <text x="984" y="454" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Status: <tspan font-weight="700" fill="#16A34A">Approved</tspan>  •  Verified Organizer</text>
    <rect x="984" y="466" width="352" height="28" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
    <text x="1160" y="484" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Manage Organization Settings</text>
  </g>

  <!-- ROW 1.5: 7/12 REVENUE BAR CHART + 5/12 EVENTS & ATTENDANCE MIX DONUT -->
  <g id="org-row1-5">
    <rect x="80" y="526" width="728" height="270" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
    <text x="104" y="556" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#0F172A">Event Revenue Breakdown</text>
    <text x="104" y="574" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Converted gross ticket revenue across active events (INR)</text>
    <text x="784" y="556" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Full Analytics →</text>
    
      <text x="104" y="594" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">Sonic Horizon Music &amp; Tech Fest</text>
      <text x="784" y="594" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹8,54,000 • 342 sold</text>
      <rect x="104" y="602" width="680" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="104" y="602" width="646" height="9" rx="4.5" fill="url(#org-brandGrad)"/>
    
      <text x="104" y="632" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">AI Systems &amp; Architecture Summit</text>
      <text x="784" y="632" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹3,12,000 • 210 sold</text>
      <rect x="104" y="640" width="680" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="104" y="640" width="313" height="9" rx="4.5" fill="url(#org-brandGrad)"/>
    
      <text x="104" y="670" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">Indie Acoustic Courtyard Live</text>
      <text x="784" y="670" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹1,84,500 • 148 sold</text>
      <rect x="104" y="678" width="680" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="104" y="678" width="204" height="9" rx="4.5" fill="url(#org-brandGrad)"/>
    
      <text x="104" y="708" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">Design Systems Workshop</text>
      <text x="784" y="708" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹92,000 • 96 sold</text>
      <rect x="104" y="716" width="680" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="104" y="716" width="122" height="9" rx="4.5" fill="url(#org-brandGrad)"/>
    
      <text x="104" y="746" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">Other Active Events (8)</text>
      <text x="784" y="746" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹40,000 • 50 sold</text>
      <rect x="104" y="754" width="680" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="104" y="754" width="68" height="9" rx="4.5" fill="url(#org-brandGrad)"/>
    

    <rect x="832" y="526" width="528" height="270" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
    <text x="856" y="556" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#0F172A">Events &amp; Attendance Mix</text>
    <text x="856" y="574" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Distribution across event approvals and gate check-ins</text>

    <circle cx="918" cy="642" r="42" fill="none" stroke="#10B981" stroke-width="16" stroke-dasharray="197.92 65.97" stroke-dashoffset="0.00" transform="rotate(-90 918 642)"/><circle cx="918" cy="642" r="42" fill="none" stroke="#F59E0B" stroke-width="16" stroke-dasharray="44.86 219.03" stroke-dashoffset="-197.92" transform="rotate(-90 918 642)"/><circle cx="918" cy="642" r="42" fill="none" stroke="#EF4444" stroke-width="16" stroke-dasharray="21.11 242.78" stroke-dashoffset="-242.78" transform="rotate(-90 918 642)"/>
    <text x="918" y="640" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#0F172A">12</text>
    <text x="918" y="655" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">Events</text>

    <text x="992" y="622" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#047857">● Approved</text>
    <text x="1336" y="622" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">9 (75%)</text>
    <text x="992" y="646" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#D97706">● Pending</text>
    <text x="1336" y="646" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">2 (17%)</text>
    <text x="992" y="670" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#DC2626">● Rejected</text>
    <text x="1336" y="670" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">1 (8%)</text>

    <line x1="856" y1="706" x2="1336" y2="706" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="856" y="720" width="152" height="56" rx="8" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
    <text x="932" y="741" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Confirmed</text>
    <text x="932" y="763" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#0F172A">846</text>

    <rect x="1020" y="720" width="152" height="56" rx="8" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1"/>
    <text x="1096" y="741" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#047857">Checked In</text>
    <text x="1096" y="763" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#047857">612</text>

    <rect x="1184" y="720" width="152" height="56" rx="8" fill="#FEF2F2" stroke="#FECACA" stroke-width="1"/>
    <text x="1260" y="741" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#DC2626">Cancelled</text>
    <text x="1260" y="763" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#DC2626">24</text>
  </g>

  <!-- ROW 2: FULL-WIDTH MY EVENTS -->
  <g id="org-my-events">
    <rect x="80" y="816" width="1280" height="288" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
    <text x="104" y="848" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#0F172A">My Events</text>
    <text x="104" y="868" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#64748B">12 active events</text>
    <text x="1336" y="856" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#7C3AED">+ New Event</text>
    <line x1="80" y1="884" x2="1360" y2="884" stroke="#E2E8F0" stroke-width="1.2"/>
    
      
      <text x="104" y="918" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="700" fill="#0F172A">Sonic Horizon Music &amp; Tech Fest</text>
      <text x="104" y="940" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#64748B">May 18, 2026  •  342 attendees  •  ₹8,54,000</text>
      <rect x="444" y="926" width="72" height="20" rx="10" fill="#DCFCE7"/>
      <text x="480" y="940" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#15803D">approved</text>

      <rect x="1028" y="910" width="70" height="30" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1063" y="929" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">View</text>
      
        <rect x="1108" y="910" width="142" height="30" rx="7" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1"/>
        <text x="1179" y="929" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#047857">🔒 Approved • Locked</text>
      
      <rect x="1260" y="910" width="76" height="30" rx="7" fill="#FFFFFF" stroke="#FECACA" stroke-width="1"/>
      <text x="1298" y="929" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#DC2626">Delete</text>
    
      <line x1="80" y1="960" x2="1360" y2="960" stroke="#F1F5F9" stroke-width="1.2"/>
      <text x="104" y="988" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="700" fill="#0F172A">AI Builders Workshop Series</text>
      <text x="104" y="1010" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#64748B">Jun 04, 2026  •  0 attendees  •  ₹0</text>
      <rect x="444" y="996" width="72" height="20" rx="10" fill="#FEF3C7"/>
      <text x="480" y="1010" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#B45309">pending</text>

      <rect x="1028" y="980" width="70" height="30" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1063" y="999" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">View</text>
      
        <rect x="1108" y="980" width="142" height="30" rx="7" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
        <text x="1179" y="999" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">✎ Edit Event</text>
      
      <rect x="1260" y="980" width="76" height="30" rx="7" fill="#FFFFFF" stroke="#FECACA" stroke-width="1"/>
      <text x="1298" y="999" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#DC2626">Delete</text>
    
      <line x1="80" y1="1030" x2="1360" y2="1030" stroke="#F1F5F9" stroke-width="1.2"/>
      <text x="104" y="1058" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="700" fill="#0F172A">Indie Acoustic Night Vol. 2</text>
      <text x="104" y="1080" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#64748B">Jun 19, 2026  •  180 attendees  •  ₹2,70,000</text>
      <rect x="444" y="1066" width="72" height="20" rx="10" fill="#DCFCE7"/>
      <text x="480" y="1080" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#15803D">approved</text>

      <rect x="1028" y="1050" width="70" height="30" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1063" y="1069" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">View</text>
      
        <rect x="1108" y="1050" width="142" height="30" rx="7" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1"/>
        <text x="1179" y="1069" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#047857">🔒 Approved • Locked</text>
      
      <rect x="1260" y="1050" width="76" height="30" rx="7" fill="#FFFFFF" stroke="#FECACA" stroke-width="1"/>
      <text x="1298" y="1069" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#DC2626">Delete</text>
    
  </g>

  <!-- ROW 3: 1/2 RECENT ATTENDEES + 1/2 RECENT ACTIVITY -->
  <g id="org-row3">
    <rect x="80" y="1124" width="626" height="270" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
    <text x="104" y="1156" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#0F172A">Recent Attendees</text>
    <text x="684" y="1156" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#7C3AED">View All</text>
    <line x1="80" y1="1180" x2="706" y2="1180" stroke="#E2E8F0" stroke-width="1.2"/>
    
      
      <text x="104" y="1218" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#0F172A">Aarav Mehta</text>
      <text x="104" y="1237" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#64748B">Sonic Horizon Music &amp; Tech Fest</text>
      <text x="684" y="1228" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">₹5,897</text>
    
      <line x1="80" y1="1256" x2="706" y2="1256" stroke="#F1F5F9" stroke-width="1.2"/>
      <text x="104" y="1282" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#0F172A">Priya Sharma</text>
      <text x="104" y="1301" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#64748B">Sonic Horizon Music &amp; Tech Fest</text>
      <text x="684" y="1292" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">₹2,948</text>
    
      <line x1="80" y1="1320" x2="706" y2="1320" stroke="#F1F5F9" stroke-width="1.2"/>
      <text x="104" y="1346" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#0F172A">Kabir Nair</text>
      <text x="104" y="1365" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#64748B">Indie Acoustic Night Vol. 2</text>
      <text x="684" y="1356" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">₹1,770</text>
    

    <rect x="734" y="1124" width="626" height="270" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#org-shadow)"/>
    <text x="758" y="1152" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#0F172A">Recent Activity</text>
    <text x="758" y="1170" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#64748B">Remembered for the last 30 days (up to 30 recent items)</text>
    <rect x="1206" y="1138" width="132" height="22" rx="11" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
    <text x="1272" y="1153" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="600" fill="#7C3AED">Last 30 days • Max 30</text>
    <line x1="734" y1="1180" x2="1360" y2="1180" stroke="#E2E8F0" stroke-width="1.2"/>
    
      
      <text x="758" y="1215" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Ticket Sold</text>
      <text x="758" y="1232" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#475569">Sonic Horizon Music &amp; Tech Fest • VIP Pass (×2)</text>
      <text x="758" y="1248" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#94A3B8">Today, 11:42 AM</text>
    
      <line x1="734" y1="1256" x2="1360" y2="1256" stroke="#F1F5F9" stroke-width="1.2"/>
      <text x="758" y="1279" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Event Published</text>
      <text x="758" y="1296" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#475569">&quot;Sonic Horizon Music &amp; Tech Fest&quot; (342 attendees)</text>
      <text x="758" y="1312" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#94A3B8">Yesterday, 4:15 PM</text>
    
      <line x1="734" y1="1320" x2="1360" y2="1320" stroke="#F1F5F9" stroke-width="1.2"/>
      <text x="758" y="1343" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Event Created</text>
      <text x="758" y="1360" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#475569">&quot;AI Builders Workshop Series&quot; (Pending Review)</text>
      <text x="758" y="1376" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#94A3B8">May 08, 2026</text>
    
  </g>

  <g id="org-footer">
    <rect x="0" y="1430" width="1440" height="170" fill="#115E59"/>
    <line x1="0" y1="1430" x2="1440" y2="1430" stroke="#0F766E" stroke-width="1.5"/>
    <g transform="translate(80, 1456)">
    <rect width="28" height="28" rx="7" fill="#FFFFFF"/>
    <g transform="scale(1.1666666666666667)" fill="none" stroke="#115E59" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="118" y="1475" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="17" font-weight="700" fill="#FFFFFF">Frontrow</text>
    <text x="80" y="1502" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#CCFBF1">Your pass to the rooms where culture happens.</text>

    <rect x="420" y="1452" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1470" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Quick Links:</text>
    <text x="512" y="1470" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">Home   |   Events   |   Categories   |   My Bookings   |   Organizer Application</text>

    <rect x="420" y="1486" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1504" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Project &amp; About:</text>
    <text x="536" y="1504" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">About Project   |   Features   |   Architecture   |   GitHub Repo</text>

    <rect x="420" y="1520" width="940" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1538" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Support:</text>
    <text x="490" y="1538" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">FAQ   |   Contact Support</text>
    <text x="1045" y="1538" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Legal:</text>
    <text x="1087" y="1538" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">Privacy Policy   |   Terms of Service   |   Refund Policy</text>

    <line x1="80" y1="1562" x2="1360" y2="1562" stroke="#0F766E" stroke-width="1"/>
    <text x="80" y="1583" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#99F6E4">© 2026 Frontrow. All rights reserved.</text>
    <text x="1360" y="1583" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#CCFBF1">Crafted with passion by <tspan font-weight="600" fill="#FFFFFF">Nilesh Somani</tspan></text>
  </g>
</svg>
```

</details>

---

## 5. Admin Panel (`AdminShell.jsx` + `AdminSidebar.jsx` + `AdminDashboard.jsx`)

- **Route / Component:** `/dashboard` (Admin / Head Admin role)
- **Rendered High-Res PNG:** [`docs/assets/wireframe-admin-panel.png`](assets/wireframe-admin-panel.png) (2960 × 3000 px @2x)

![5. Admin Panel (`AdminShell.jsx` + `AdminSidebar.jsx` + `AdminDashboard.jsx`)](assets/wireframe-admin-panel.png)

### Component & Grid Mapping

| Section | React Component / Layout Grid | Key UI Elements |
| :--- | :--- | :--- |
| AdminShell & AdminSidebar | `AdminShell.jsx` + `AdminSidebar.jsx` (`lg:w-60 sticky`) | `Admin Console` + `Head Admin` badge, 10 nav items (`Overview`, `Events [7]`, `Users`, `Applications [4]`, `Attendees`, `Analytics`, `Permissions`, `Error Logs [3]`, `Audit Logs`, `Website Settings`) + `Categories [2]` trigger |
| Header & 6 KPI Cards | `AdminDashboard.jsx` (`xl:grid-cols-3` 3×2 grid) | `Admin Dashboard`, `Categories`, `Manage Users` CTA + `Total Users`, `Active Organizers`, `Total Events`, `Total Revenue`, `Pending Events`, `Pending Apps` |
| Row 1 Charts (7/12 + 5/12) | `AdminDashboard.jsx` (`lg:grid-cols-12`) | `Platform Revenue by Top Events` bar chart + `Event Moderation & User Roles` donut (`Attendees | Organizers | Admins`) |
| Row 2 Moderation Queues | `AdminDashboard.jsx` (`xl:grid-cols-3`) | 3-col queues: `Events Awaiting Review (7)`, `Organizer Apps (4)`, `Recent Users` |
| Row 3 Audit & System Alerts | `AdminDashboard.jsx` (`lg:grid-cols-2`) | `Recent Admin Actions` audit feed + `System Alerts (3)` severity error log feed + `Footer` |

<details>
<summary>View Clean Architectural SVG Source (1480 × 1500)</summary>

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1480 1500" width="1480" height="1500">
  
  <defs>
    <linearGradient id="adm-brandGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <linearGradient id="adm-indigoGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#9333EA"/>
    </linearGradient>
    <linearGradient id="adm-heroBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="adm-passBanner" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#3B0764"/>
      <stop offset="55%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#DB2777"/>
    </linearGradient>
    <filter id="adm-shadow" x="-4%" y="-4%" width="108%" height="112%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0F172A" flood-opacity="0.06"/>
    </filter>
    <filter id="adm-shadowLg" x="-6%" y="-6%" width="112%" height="118%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0F172A" flood-opacity="0.16"/>
    </filter>
  </defs>
  <rect width="1480" height="1500" fill="#F8FAFC"/>
  <g id="adm-navbar">
    <rect x="0" y="0" width="1480" height="64" fill="#FFFFFF"/>
    <line x1="0" y1="64" x2="1480" y2="64" stroke="#E2E8F0" stroke-width="1.2"/>
    <g transform="translate(80, 17)">
    <rect width="30" height="30" rx="8" fill="url(#adm-brandGrad)"/>
    <g transform="scale(1.25)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="120" y="37" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#0F172A" letter-spacing="-0.3">Frontrow</text>
    <text x="565.8" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Home</text><text x="642.8000000000001" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Events</text><text x="742" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Categories</text><rect x="805" y="16" width="139" height="32" rx="6" fill="#F5F3FF"/><text x="874.5" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#7C3AED">Admin Dashboard</text>
    
      <circle cx="1335" cy="32" r="15" fill="#EDE9FE" stroke="#C4B5FD" stroke-width="1"/>
      <text x="1335" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#7C3AED">N</text>
      <text x="1356" y="36" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#1E293B">Nilesh</text>
      <circle cx="1302" cy="32" r="13" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
      <path d="M 1299 34 h 6 l -1 -4 a 2 2 0 0 0 -4 0 z" fill="#64748B"/>
      <circle cx="1310" cy="24" r="5.5" fill="#EF4444"/>
      <text x="1310" y="27" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8" font-weight="700" fill="#FFFFFF">3</text>
      <rect x="1200" y="17" width="82" height="30" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1241" y="36" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#334155">EN · INR</text>
    
  </g>

  <!-- LEFT STICKY ADMIN SIDEBAR (w-60 = 240px) -->
  <g id="admin-sidebar">
    <rect x="0" y="64" width="240" height="1266" fill="#FFFFFF"/>
    <line x1="240" y1="64" x2="240" y2="1330" stroke="#E2E8F0" stroke-width="1.2"/>

    <text x="18" y="92" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="800" fill="#7C3AED" letter-spacing="0.6">ADMIN CONSOLE</text>
    <rect x="142" y="78" width="80" height="20" rx="10" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
    <text x="182" y="92" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="700" fill="#6D28D9">Head Admin</text>
    <text x="18" y="118" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13.5" font-weight="700" fill="#0F172A">Nilesh Somani</text>
    <line x1="0" y1="136" x2="240" y2="136" stroke="#F1F5F9" stroke-width="1.2"/>

    
      <rect x="12" y="152" width="216" height="36" rx="9" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
      <circle cx="30" cy="170" r="4.5" fill="#7C3AED"/>
      <text x="46" y="174" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#6D28D9">Overview</text>
      
    
      <rect x="12" y="194" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="212" r="4.5" fill="#94A3B8"/>
      <text x="46" y="216" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Events</text>
      
        <rect x="194" y="203" width="24" height="18" rx="9" fill="#FEF3C7"/>
        <text x="206" y="216" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="700" fill="#92400E">7</text>
      
    
      <rect x="12" y="236" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="254" r="4.5" fill="#94A3B8"/>
      <text x="46" y="258" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Users</text>
      
    
      <rect x="12" y="278" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="296" r="4.5" fill="#94A3B8"/>
      <text x="46" y="300" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Applications</text>
      
        <rect x="194" y="287" width="24" height="18" rx="9" fill="#EDE9FE"/>
        <text x="206" y="300" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="700" fill="#6D28D9">4</text>
      
    
      <rect x="12" y="320" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="338" r="4.5" fill="#94A3B8"/>
      <text x="46" y="342" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Attendees</text>
      
    
      <rect x="12" y="362" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="380" r="4.5" fill="#94A3B8"/>
      <text x="46" y="384" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Analytics</text>
      
    
      <rect x="12" y="404" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="422" r="4.5" fill="#94A3B8"/>
      <text x="46" y="426" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Permissions</text>
      
    
      <rect x="12" y="446" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="464" r="4.5" fill="#94A3B8"/>
      <text x="46" y="468" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Error Logs</text>
      
        <rect x="194" y="455" width="24" height="18" rx="9" fill="#FFE4E6"/>
        <text x="206" y="468" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="700" fill="#BE123C">3</text>
      
    
      <rect x="12" y="488" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="506" r="4.5" fill="#94A3B8"/>
      <text x="46" y="510" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Audit Logs</text>
      
    
      <rect x="12" y="530" width="216" height="36" rx="9" fill="transparent" stroke="transparent" stroke-width="1"/>
      <circle cx="30" cy="548" r="4.5" fill="#94A3B8"/>
      <text x="46" y="552" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#475569">Website Settings</text>
      
    

    <line x1="0" y1="1256" x2="240" y2="1256" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="14" y="1270" width="212" height="40" rx="10" fill="#FDF4FF" stroke="#F5D0FE" stroke-width="1.2"/>
    <text x="48" y="1295" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#A21CAF">Categories</text>
    <rect x="188" y="1281" width="24" height="18" rx="9" fill="#FBBF24"/>
    <text x="200" y="1294" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="700" fill="#0F172A">2</text>
  </g>

  <!-- MAIN ADMIN DASHBOARD -->
  <g id="admin-main">
    <!-- Header -->
    <text x="272" y="110" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="26" font-weight="800" fill="#0F172A">Admin Dashboard</text>
    <text x="272" y="132" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" fill="#64748B">Executive overview, live moderation queues, and platform health</text>

    <rect x="1144" y="94" width="134" height="36" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="1198" y="117" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#334155">Categories</text>
    <rect x="1246" y="103" width="20" height="18" rx="9" fill="#FBBF24"/>
    <text x="1256" y="116" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="700" fill="#0F172A">2</text>

    <rect x="1290" y="94" width="150" height="36" rx="8" fill="url(#adm-brandGrad)"/>
    <text x="1365" y="117" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#FFFFFF">Manage Users</text>

    <!-- 6 KPI Cards (3x2) -->
    
      <rect x="272" y="158" width="377.3333333333333" height="80" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
      <rect x="290" y="176" width="44" height="44" rx="10" fill="#DBEAFE"/>
      <text x="312" y="204" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#2563EB">☺</text>
      <text x="348" y="192" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Total Users</text>
      <text x="348" y="218" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="800" fill="#0F172A">4,820</text>
    
      <rect x="667.3333333333333" y="158" width="377.3333333333333" height="80" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
      <rect x="685.3333333333333" y="176" width="44" height="44" rx="10" fill="#CCFBF1"/>
      <text x="707.3333333333333" y="204" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#0D9488">✓</text>
      <text x="743.3333333333333" y="192" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Active Organizers</text>
      <text x="743.3333333333333" y="218" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="800" fill="#0F172A">85</text>
    
      <rect x="1062.6666666666665" y="158" width="377.3333333333333" height="80" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
      <rect x="1080.6666666666665" y="176" width="44" height="44" rx="10" fill="#DCFCE7"/>
      <text x="1102.6666666666665" y="204" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#16A34A">▤</text>
      <text x="1138.6666666666665" y="192" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Total Events</text>
      <text x="1138.6666666666665" y="218" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="800" fill="#0F172A">250</text>
    
      <rect x="272" y="252" width="377.3333333333333" height="80" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
      <rect x="290" y="270" width="44" height="44" rx="10" fill="#D1FAE5"/>
      <text x="312" y="298" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#059669">₹</text>
      <text x="348" y="286" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Total Revenue</text>
      <text x="348" y="312" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="800" fill="#0F172A">₹48,64,200</text>
    
      <rect x="667.3333333333333" y="252" width="377.3333333333333" height="80" rx="12" fill="#FFFFFF" stroke="#FCD34D" stroke-width="1.2" filter="url(#adm-shadow)"/>
      <rect x="685.3333333333333" y="270" width="44" height="44" rx="10" fill="#FEF3C7"/>
      <text x="707.3333333333333" y="298" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#D97706">◷</text>
      <text x="743.3333333333333" y="286" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Pending Events</text>
      <text x="743.3333333333333" y="312" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="800" fill="#0F172A">7</text>
    
      <rect x="1062.6666666666665" y="252" width="377.3333333333333" height="80" rx="12" fill="#FFFFFF" stroke="#C4B5FD" stroke-width="1.2" filter="url(#adm-shadow)"/>
      <rect x="1080.6666666666665" y="270" width="44" height="44" rx="10" fill="#EDE9FE"/>
      <text x="1102.6666666666665" y="298" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="18" font-weight="700" fill="#7C3AED">★</text>
      <text x="1138.6666666666665" y="286" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500" fill="#64748B">Pending Apps</text>
      <text x="1138.6666666666665" y="312" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="800" fill="#0F172A">4</text>
    

    <!-- Row 1: 7/12 Revenue Chart + 5/12 Moderation & Roles Donut -->
    <rect x="272" y="356" width="666" height="270" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
    <text x="296" y="386" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15.5" font-weight="700" fill="#0F172A">Platform Revenue by Top Events</text>
    <text x="296" y="404" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Gross ticket sales converted to INR</text>
    <text x="914" y="386" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Detailed Analytics →</text>
    
      <text x="296" y="426" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">Sonic Horizon Music &amp; Tech Fest</text>
      <text x="914" y="426" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹8,54,000 • 342 sold</text>
      <rect x="296" y="434" width="618" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="296" y="434" width="587" height="9" rx="4.5" fill="url(#adm-indigoGrad)"/>
    
      <text x="296" y="464" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">National FinTech Conclave</text>
      <text x="914" y="464" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹6,20,000 • 248 sold</text>
      <rect x="296" y="472" width="618" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="296" y="472" width="445" height="9" rx="4.5" fill="url(#adm-indigoGrad)"/>
    
      <text x="296" y="502" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">AI Systems &amp; Architecture Summit</text>
      <text x="914" y="502" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹4,90,000 • 210 sold</text>
      <rect x="296" y="510" width="618" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="296" y="510" width="346" height="9" rx="4.5" fill="url(#adm-indigoGrad)"/>
    
      <text x="296" y="540" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">India Design Biennale</text>
      <text x="914" y="540" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹3,45,000 • 190 sold</text>
      <rect x="296" y="548" width="618" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="296" y="548" width="247" height="9" rx="4.5" fill="url(#adm-indigoGrad)"/>
    
      <text x="296" y="578" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">Marathon Bengaluru 2026</text>
      <text x="914" y="578" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#475569">₹2,80,000 • 560 sold</text>
      <rect x="296" y="586" width="618" height="9" rx="4.5" fill="#F1F5F9"/>
      <rect x="296" y="586" width="198" height="9" rx="4.5" fill="url(#adm-indigoGrad)"/>
    

    <rect x="960" y="356" width="480" height="270" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
    <text x="984" y="386" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15.5" font-weight="700" fill="#0F172A">Event Moderation &amp; User Roles</text>
    <text x="984" y="404" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Live event approval breakdown and active account roles</text>

    <circle cx="1042" cy="472" r="42" fill="none" stroke="#10B981" stroke-width="16" stroke-dasharray="229.59 34.31" stroke-dashoffset="0.00" transform="rotate(-90 1042 472)"/><circle cx="1042" cy="472" r="42" fill="none" stroke="#F59E0B" stroke-width="16" stroke-dasharray="23.75 240.14" stroke-dashoffset="-229.59" transform="rotate(-90 1042 472)"/><circle cx="1042" cy="472" r="42" fill="none" stroke="#EF4444" stroke-width="16" stroke-dasharray="10.56 253.34" stroke-dashoffset="-253.34" transform="rotate(-90 1042 472)"/>
    <text x="1042" y="470" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#0F172A">250</text>
    <text x="1042" y="485" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#64748B">Events</text>

    <text x="1112" y="452" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#047857">● Approved</text>
    <text x="1416" y="452" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">218</text>
    <text x="1112" y="476" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#D97706">● Pending</text>
    <text x="1416" y="476" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">21</text>
    <text x="1112" y="500" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="600" fill="#DC2626">● Rejected</text>
    <text x="1416" y="500" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#0F172A">11</text>

    <line x1="984" y1="536" x2="1416" y2="536" stroke="#F1F5F9" stroke-width="1.2"/>
    <rect x="984" y="550" width="136" height="56" rx="8" fill="#EFF6FF" stroke="#BFDBFE" stroke-width="1"/>
    <text x="1052" y="571" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#1D4ED8">Attendees</text>
    <text x="1052" y="593" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#0F172A">4,727</text>

    <rect x="1132" y="550" width="136" height="56" rx="8" fill="#F0FDFA" stroke="#99F6E4" stroke-width="1"/>
    <text x="1200" y="571" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#0F766E">Organizers</text>
    <text x="1200" y="593" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#0F172A">85</text>

    <rect x="1280" y="550" width="136" height="56" rx="8" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
    <text x="1348" y="571" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#6D28D9">Admins</text>
    <text x="1348" y="593" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="#0F172A">8</text>

    <!-- Row 2: 3-col Queues -->
    <rect x="272" y="646" width="377.3333333333333" height="266" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
    <text x="290" y="678" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14.5" font-weight="700" fill="#0F172A">Events Awaiting Review (7)</text>
    <text x="631.3333333333333" y="678" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Review All →</text>
    <line x1="272" y1="696" x2="649.3333333333333" y2="696" stroke="#E2E8F0" stroke-width="1"/>
    
      
      <text x="290" y="732" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Neon Future Rooftop Live</text>
      <text x="290" y="752" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Event Date: Jun 12, 2026</text>
      <rect x="563.3333333333333" y="724" width="70" height="26" rx="7" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
      <text x="598.3333333333333" y="741" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#7C3AED">Moderate</text>
    
      <line x1="272" y1="772" x2="649.3333333333333" y2="772" stroke="#F1F5F9" stroke-width="1"/>
      <text x="290" y="796" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Quantum Computing Bootcamp</text>
      <text x="290" y="816" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Event Date: Jun 18, 2026</text>
      <rect x="563.3333333333333" y="788" width="70" height="26" rx="7" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
      <text x="598.3333333333333" y="805" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#7C3AED">Moderate</text>
    
      <line x1="272" y1="836" x2="649.3333333333333" y2="836" stroke="#F1F5F9" stroke-width="1"/>
      <text x="290" y="860" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Street Food Carnival Pune</text>
      <text x="290" y="880" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Event Date: Jun 24, 2026</text>
      <rect x="563.3333333333333" y="852" width="70" height="26" rx="7" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
      <text x="598.3333333333333" y="869" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#7C3AED">Moderate</text>
    

    <rect x="667.3333333333333" y="646" width="377.3333333333333" height="266" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
    <text x="685.3333333333333" y="678" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14.5" font-weight="700" fill="#0F172A">Organizer Apps (4)</text>
    <text x="1026.6666666666665" y="678" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Review All →</text>
    <line x1="667.3333333333333" y1="696" x2="1044.6666666666665" y2="696" stroke="#E2E8F0" stroke-width="1"/>
    
      
      <text x="685.3333333333333" y="732" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Rohan Kulkarni</text>
      <text x="685.3333333333333" y="752" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">rohan@stagecraft.in</text>
      <rect x="968.6666666666665" y="724" width="60" height="26" rx="7" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
      <text x="998.6666666666665" y="741" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#7C3AED">Review</text>
    
      <line x1="667.3333333333333" y1="772" x2="1044.6666666666665" y2="772" stroke="#F1F5F9" stroke-width="1"/>
      <text x="685.3333333333333" y="796" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Meera Deshmukh</text>
      <text x="685.3333333333333" y="816" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">meera@soundwave.co</text>
      <rect x="968.6666666666665" y="788" width="60" height="26" rx="7" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
      <text x="998.6666666666665" y="805" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#7C3AED">Review</text>
    
      <line x1="667.3333333333333" y1="836" x2="1044.6666666666665" y2="836" stroke="#F1F5F9" stroke-width="1"/>
      <text x="685.3333333333333" y="860" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Vikram Joshi</text>
      <text x="685.3333333333333" y="880" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">vikram@techmeet.org</text>
      <rect x="968.6666666666665" y="852" width="60" height="26" rx="7" fill="#F5F3FF" stroke="#DDD6FE" stroke-width="1"/>
      <text x="998.6666666666665" y="869" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#7C3AED">Review</text>
    

    <rect x="1062.6666666666665" y="646" width="377.3333333333333" height="266" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
    <text x="1080.6666666666665" y="678" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14.5" font-weight="700" fill="#0F172A">Recent Users</text>
    <text x="1421.9999999999998" y="678" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Manage All →</text>
    <line x1="1062.6666666666665" y1="696" x2="1439.9999999999998" y2="696" stroke="#E2E8F0" stroke-width="1"/>
    
      
      <text x="1080.6666666666665" y="732" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#0F172A">Nilesh Somani</text>
      <text x="1080.6666666666665" y="752" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">nilesh@frontrow.events</text>
      <rect x="1351.9999999999998" y="727" width="72" height="20" rx="10" fill="#EDE9FE"/>
      <text x="1387.9999999999998" y="740.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#6D28D9">headAdmin</text>
    
      <line x1="1062.6666666666665" y1="772" x2="1439.9999999999998" y2="772" stroke="#F1F5F9" stroke-width="1"/>
      <text x="1080.6666666666665" y="796" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#0F172A">Apex Live Events</text>
      <text x="1080.6666666666665" y="816" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">events@apexlive.in</text>
      <rect x="1351.9999999999998" y="791" width="72" height="20" rx="10" fill="#DBEAFE"/>
      <text x="1387.9999999999998" y="804.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#1D4ED8">organizer</text>
    
      <line x1="1062.6666666666665" y1="836" x2="1439.9999999999998" y2="836" stroke="#F1F5F9" stroke-width="1"/>
      <text x="1080.6666666666665" y="860" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="600" fill="#0F172A">Aarav Mehta</text>
      <text x="1080.6666666666665" y="880" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">aarav.mehta@example.com</text>
      <rect x="1351.9999999999998" y="855" width="72" height="20" rx="10" fill="#F1F5F9"/>
      <text x="1387.9999999999998" y="868.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="600" fill="#334155">user</text>
    

    <!-- Row 3: 2-col Audit & System Alerts -->
    <rect x="272" y="932" width="573" height="348" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
    <text x="290" y="964" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14.5" font-weight="700" fill="#0F172A">Recent Admin Actions</text>
    <text x="827" y="964" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#7C3AED">Audit Logs →</text>
    <line x1="272" y1="984" x2="845" y2="984" stroke="#E2E8F0" stroke-width="1"/>
    
      
      <text x="290" y="1020" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">APPROVE_EVENT  •  <tspan fill="#7C3AED">Event</tspan></text>
      <text x="290" y="1040" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Approved &quot;Sonic Horizon Music &amp; Tech Fest&quot; (Nilesh)</text>
      <text x="827" y="1020" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#94A3B8">2m ago</text>
    
      <line x1="272" y1="1062" x2="845" y2="1062" stroke="#F1F5F9" stroke-width="1"/>
      <text x="290" y="1086" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">GRANT_PERMISSION  •  <tspan fill="#7C3AED">User</tspan></text>
      <text x="290" y="1106" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Enabled analytics_view for organizer Apex Live (Nilesh)</text>
      <text x="827" y="1086" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#94A3B8">18m ago</text>
    
      <line x1="272" y1="1128" x2="845" y2="1128" stroke="#F1F5F9" stroke-width="1"/>
      <text x="290" y="1152" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">APPROVE_ORGANIZER  •  <tspan fill="#7C3AED">Organizer</tspan></text>
      <text x="290" y="1172" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Verified business profile for Pulse Collective (Admin)</text>
      <text x="827" y="1152" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#94A3B8">1h ago</text>
    
      <line x1="272" y1="1194" x2="845" y2="1194" stroke="#F1F5F9" stroke-width="1"/>
      <text x="290" y="1218" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">UPDATE_SETTINGS  •  <tspan fill="#7C3AED">Platform</tspan></text>
      <text x="290" y="1238" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Updated dual gateway config Razorpay + Stripe (Head Admin)</text>
      <text x="827" y="1218" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" fill="#94A3B8">3h ago</text>
    

    <rect x="867" y="932" width="573" height="348" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" filter="url(#adm-shadow)"/>
    <text x="885" y="964" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14.5" font-weight="700" fill="#0F172A">System Alerts (3)</text>
    <text x="1422" y="964" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="600" fill="#E11D48">Error Logs →</text>
    <line x1="867" y1="984" x2="1440" y2="984" stroke="#E2E8F0" stroke-width="1"/>
    
      
      <rect x="885" y="1012" width="66" height="18" rx="9" fill="#FEE2E2"/>
      <text x="918" y="1024.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="800" fill="#B91C1C">CRITICAL</text>
      <text x="961" y="1025" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">Stripe Webhook Timeout</text>
      <text x="885" y="1048" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">2 retry attempts failed on checkout.session.completed</text>
      <rect x="1356" y="1018" width="66" height="26" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1389" y="1035" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#334155">Inspect</text>
    
      <line x1="867" y1="1082" x2="1440" y2="1082" stroke="#F1F5F9" stroke-width="1"/>
      <rect x="885" y="1098" width="66" height="18" rx="9" fill="#FEF3C7"/>
      <text x="918" y="1110.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="800" fill="#B45309">WARNING</text>
      <text x="961" y="1111" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">2 Categories Pending Review</text>
      <text x="885" y="1134" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Custom organizer categories awaiting moderation</text>
      <rect x="1356" y="1104" width="66" height="26" rx="6" fill="#D97706" stroke="#D97706" stroke-width="1"/>
      <text x="1389" y="1121" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#FFFFFF">Review</text>
    
      <line x1="867" y1="1168" x2="1440" y2="1168" stroke="#F1F5F9" stroke-width="1"/>
      <rect x="885" y="1184" width="66" height="18" rx="9" fill="#DBEAFE"/>
      <text x="918" y="1196.5" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="800" fill="#1D4ED8">INFO</text>
      <text x="961" y="1197" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" font-weight="700" fill="#0F172A">7 Event(s) Pending Approval</text>
      <text x="885" y="1220" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#64748B">Review queued events in moderation console</text>
      <rect x="1356" y="1190" width="66" height="26" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
      <text x="1389" y="1207" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#334155">Inspect</text>
    
  </g>

  <g id="adm-footer">
    <rect x="0" y="1330" width="1480" height="170" fill="#115E59"/>
    <line x1="0" y1="1330" x2="1480" y2="1330" stroke="#0F766E" stroke-width="1.5"/>
    <g transform="translate(80, 1356)">
    <rect width="28" height="28" rx="7" fill="#FFFFFF"/>
    <g transform="scale(1.1666666666666667)" fill="none" stroke="#115E59" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"/>
      <path d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75" stroke-width="1.6"/>
      <path d="M6.75 16.25h10.5" stroke-width="1.6"/>
    </g>
  </g>
    <text x="118" y="1375" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="17" font-weight="700" fill="#FFFFFF">Frontrow</text>
    <text x="80" y="1402" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" fill="#CCFBF1">Your pass to the rooms where culture happens.</text>

    <rect x="420" y="1352" width="980" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1370" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Quick Links:</text>
    <text x="512" y="1370" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">Home   |   Events   |   Categories   |   My Bookings   |   Organizer Application</text>

    <rect x="420" y="1386" width="980" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1404" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Project &amp; About:</text>
    <text x="536" y="1404" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">About Project   |   Features   |   Architecture   |   GitHub Repo</text>

    <rect x="420" y="1420" width="980" height="28" rx="6" fill="#134E4A" stroke="#0F766E" stroke-width="1"/>
    <text x="434" y="1438" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Support:</text>
    <text x="490" y="1438" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">FAQ   |   Contact Support</text>
    <text x="1085" y="1438" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" fill="#99F6E4">Legal:</text>
    <text x="1127" y="1438" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#F0FDFA">Privacy Policy   |   Terms of Service   |   Refund Policy</text>

    <line x1="80" y1="1462" x2="1400" y2="1462" stroke="#0F766E" stroke-width="1"/>
    <text x="80" y="1483" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#99F6E4">© 2026 Frontrow. All rights reserved.</text>
    <text x="1400" y="1483" text-anchor="end" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#CCFBF1">Crafted with passion by <tspan font-weight="600" fill="#FFFFFF">Nilesh Somani</tspan></text>
  </g>
</svg>
```

</details>

