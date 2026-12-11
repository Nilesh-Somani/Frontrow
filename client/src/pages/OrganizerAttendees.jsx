import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
    ExportIcon,
    UserGroupIcon,
    ConfirmedIcon,
    PendingIcon,
    CancelledIcon,
    QrScanIcon,
    MailIcon,
} from "../components/Icon";
import DataManagementLayout from "../layouts/DataManagementLayout";
import BulkActionBar from "../components/BulkActionBar";
import Pagination from "../components/Pagination";
import StatCard from "../components/StatCard";
import { Checkbox, ConfirmDialog, Form, Input, Modal, Textarea } from "../ui";
import { SkeletonTable } from "../ui/Skeleton";
import {
    fetchOrganizerAttendees,
    bulkUpdateOrganizerBookings,
    messageOrganizerAttendees,
} from "../store/organizer/organizerAttendeesSlice";
import { fetchMyEvents } from "../store/events/eventsSlice";
import { usePageTitle } from "../hooks/usePageTitle";
import { usePreferences } from "../hooks/usePreferences";
import { useDataFilters } from "../hooks/useDataFilters";
import { hasPermission } from "../utils/permissions";
import { formatMoney } from "../utils/currency";

export default function OrganizerAttendees() {
    usePageTitle("Attendee Management");
    const dispatch = useDispatch();
    const { formatDate, currency, language } = usePreferences();

    const currentUser = useSelector((state) => state.auth.user);
    const canManageStatus = hasPermission(currentUser, ["bookings_status", "bookings_manage"]);

    const {
        attendees = [],
        pagination = { total: 0, page: 1, pageCount: 1, limit: 10 },
        stats = { total: 0, confirmed: 0, pending: 0, cancelled: 0 },
        eventsList = [],
        loading,
        error,
    } = useSelector((state) => state.organizerAttendees || {});
    const { myEvents = [] } = useSelector((state) => state.events || {});

    const {
        search,
        debouncedSearch,
        filter: eventFilter,
        sortBy,
        status: statusFilter,
        page,
        limit,
        selectedIds,
        selectedCount,
        setSearch,
        setFilter: setEventFilter,
        setSortBy,
        setStatus: setStatusFilter,
        setPage,
        setLimit,
        isSelected,
        toggleSelect,
        toggleSelectAll,
        areAllSelected,
        clearSelection,
        resetFilters,
    } = useDataFilters({
        initialStatus: "",
        initialSort: "newest",
        initialLimit: 10,
    });

    const [bulkLoading, setBulkLoading] = useState(false);
    const [pendingBulkAction, setPendingBulkAction] = useState(null);
    const [feedback, setFeedback] = useState("");
    const [messageModalOpen, setMessageModalOpen] = useState(false);
    const [msgSubject, setMsgSubject] = useState("");
    const [msgBody, setMsgBody] = useState("");
    const [msgSendEmail, setMsgSendEmail] = useState(true);
    const [msgSending, setMsgSending] = useState(false);
    const [msgError, setMsgError] = useState("");

    const buildQuery = () => ({
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        eventId: eventFilter || undefined,
        sortBy,
    });

    useEffect(() => {
        dispatch(fetchMyEvents());
    }, [dispatch]);

    useEffect(() => {
        dispatch(fetchOrganizerAttendees(buildQuery()));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatch, page, limit, debouncedSearch, statusFilter, eventFilter, sortBy]);

    const handleBulkAction = async (action) => {
        if (selectedCount === 0) return;
        setBulkLoading(true);
        try {
            const res = await dispatch(
                bulkUpdateOrganizerBookings({ bookingIds: selectedIds, action })
            ).unwrap();
            clearSelection();
            setPendingBulkAction(null);
            dispatch(fetchOrganizerAttendees(buildQuery()));
            setFeedback(`${res.updatedCount} booking(s) updated via bulk ${action}.`);
            setTimeout(() => setFeedback(""), 4000);
        } finally {
            setBulkLoading(false);
        }
    };

    const handleSendMessageSubmit = async (e) => {
        e?.preventDefault();
        setMsgError("");
        if (!msgSubject.trim() || !msgBody.trim()) {
            setMsgError("Please enter both a subject and message.");
            return;
        }
        setMsgSending(true);
        try {
            const res = await dispatch(
                messageOrganizerAttendees({
                    bookingIds: selectedCount > 0 ? selectedIds : undefined,
                    eventId: selectedCount === 0 && eventFilter ? eventFilter : undefined,
                    status: selectedCount === 0 && statusFilter ? statusFilter : undefined,
                    subject: msgSubject.trim(),
                    message: msgBody.trim(),
                    sendEmailCopy: msgSendEmail,
                })
            ).unwrap();
            setMessageModalOpen(false);
            setMsgSubject("");
            setMsgBody("");
            setFeedback(res?.message || `Message sent to ${res?.data?.recipientCount || "matching"} attendee(s).`);
            setTimeout(() => setFeedback(""), 5000);
        } catch (err) {
            setMsgError(typeof err === "string" ? err : "Failed to send attendee message");
        } finally {
            setMsgSending(false);
        }
    };

    const escapeCsvCell = (value) => {
        const str = value === null || value === undefined ? "" : String(value);
        if (/[",\n\r]/.test(str)) {
            return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
    };

    const handleExport = () => {
        const headers = [
            "Booking ID",
            "Attendee Name",
            "Email",
            "Event",
            "Ticket Type",
            "Quantity",
            "Status",
            "Checked In",
            "Amount Paid",
            "Currency",
            "Booking Date",
        ];

        const rows = attendees.map((a) => [
            a._id,
            a.user
                ? `${a.user.profile?.firstName || ""} ${a.user.profile?.lastName || ""}`.trim()
                : `${a.attendee?.first_name || ""} ${a.attendee?.last_name || ""}`.trim(),
            a.user?.email || a.attendee?.email || "",
            a.event?.title || "",
            a.ticket?.name || "",
            a.ticket?.quantity || 1,
            a.status || "",
            a.checkIn?.isCheckedIn ? "Yes" : "No",
            Number(a.amountPaid || 0).toFixed(2),
            a.currency || a.event?.originalCurrency || "INR",
            formatDate(a.createdAt),
        ]);

        const csvContent = [
            headers.map(escapeCsvCell).join(","),
            ...rows.map((r) => r.map(escapeCsvCell).join(",")),
        ].join("\r\n");

        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const downloadAnchor = document.createElement("a");
        downloadAnchor.setAttribute("href", url);
        downloadAnchor.setAttribute("download", `event_attendees_page_${page}_${Date.now()}.csv`);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
        URL.revokeObjectURL(url);
    };

    const mergedEventsMap = new Map();
    [...eventsList, ...myEvents].forEach((ev) => {
        const idStr = ev?._id ? String(ev._id) : "";
        if (idStr && ev?.title && !mergedEventsMap.has(idStr)) {
            mergedEventsMap.set(idStr, { label: ev.title, value: idStr });
        }
    });

    const eventFilterOptions = [
        { label: "All Events", value: "" },
        ...Array.from(mergedEventsMap.values()),
    ];
    const hasActiveFilters = Boolean(search || eventFilter || statusFilter || sortBy !== "newest");

    return (
        <DataManagementLayout
            title="Attendees Management"
            description="Manage and track event attendees for your events"
            actions={
                <div className="flex flex-wrap items-center gap-3">
                    <Link
                        to="/verify-ticket"
                        className="bg-linear-to-r from-purple-600 to-pink-600 text-white px-5 py-3 rounded-lg flex items-center gap-2 font-medium transition shadow-xs hover:opacity-95"
                    >
                        <QrScanIcon size={20} />
                        Verify Tickets (QR)
                    </Link>
                    {canManageStatus && (
                        <button
                            type="button"
                            onClick={() => {
                                setMsgError("");
                                setMessageModalOpen(true);
                            }}
                            className="bg-teal-600 hover:bg-teal-700 text-white px-5 py-3 rounded-lg flex items-center gap-2 font-medium transition cursor-pointer shadow-xs"
                        >
                            <MailIcon size={18} />
                            Message Attendees
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleExport}
                        className="border-2 border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 dark:hover:text-white px-6 py-3 rounded-lg flex items-center gap-2 font-medium transition cursor-pointer"
                    >
                        <ExportIcon size={20} />
                        Export CSV
                    </button>
                </div>
            }
            stats={
                <>
                    <StatCard icon={<UserGroupIcon />} label="Total Attendees" value={stats.total} color="blue" />
                    <StatCard icon={<ConfirmedIcon />} label="Confirmed" value={stats.confirmed} color="green" />
                    <StatCard icon={<PendingIcon />} label="Checked In" value={stats.checkedIn ?? 0} color="yellow" />
                    <StatCard icon={<CancelledIcon />} label="Cancelled" value={stats.cancelled} color="red" />
                </>
            }
            filterProps={{
                searchValue: search,
                onSearchChange: setSearch,

                filterValue: eventFilter,
                onFilterChange: setEventFilter,
                filterOptions: eventFilterOptions,

                sortValue: sortBy,
                onSortChange: setSortBy,
                sortOptions: [
                    { label: "Newest First", value: "newest" },
                    { label: "Oldest First", value: "oldest" },
                    { label: "Highest Amount", value: "amount" },
                ],

                statusValue: statusFilter,
                onStatusChange: setStatusFilter,
                statusTabs: [
                    { label: "All", value: "" },
                    { label: "Confirmed", value: "confirmed" },
                    { label: "Cancelled", value: "cancelled" },
                    { label: "Refunded", value: "refunded" },
                ],

                onReset: resetFilters,
                hasActiveFilters,
            }}
            bulkBar={
                canManageStatus ? (
                    <BulkActionBar
                        totalVisible={attendees.length}
                        selectedCount={selectedCount}
                        allSelected={areAllSelected(attendees)}
                        onToggleSelectAll={() => toggleSelectAll(attendees)}
                        onClearSelection={clearSelection}
                        selectAllLabel="Select all attendees on page"
                        actions={[
                            {
                                label: "Message Selected",
                                variant: "indigo",
                                disabled: bulkLoading,
                                onClick: () => {
                                    setMsgError("");
                                    setMessageModalOpen(true);
                                },
                            },
                            {
                                label: "Check In Selected",
                                variant: "primary",
                                loading: bulkLoading,
                                onClick: () => handleBulkAction("checkin"),
                            },
                            {
                                label: "Confirm Selected",
                                variant: "indigo",
                                disabled: bulkLoading,
                                onClick: () => handleBulkAction("confirm"),
                            },
                            {
                                label: "Cancel Selected",
                                variant: "danger",
                                disabled: bulkLoading,
                                onClick: () => setPendingBulkAction("cancel"),
                            },
                        ]}
                    />
                ) : null
            }
            pagination={
                <Pagination
                    page={pagination.page}
                    totalPages={pagination.pageCount}
                    total={pagination.total}
                    limit={limit}
                    itemLabel="attendees"
                    onPageChange={setPage}
                    onLimitChange={setLimit}
                />
            }
        >
            {feedback && (
                <div className="mb-4 p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-sm font-medium">
                    {feedback}
                </div>
            )}

            {error && (
                <div className="mb-4 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="text-sm font-medium">{error}</span>
                    <button
                        type="button"
                        onClick={() => dispatch(fetchOrganizerAttendees(buildQuery()))}
                        className="self-start sm:self-auto px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                    >
                        Retry
                    </button>
                </div>
            )}

            {loading ? (
                <SkeletonTable rows={6} />
            ) : attendees.length === 0 ? (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-8 text-center text-gray-600 dark:text-gray-400">
                    No attendees found.
                </div>
            ) : (
                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-gray-50 dark:bg-gray-750">
                                <tr>
                                    {canManageStatus && (
                                        <th className="pl-5 pr-2 py-3 text-left w-10">
                                            <Checkbox
                                                checked={areAllSelected(attendees)}
                                                onChange={() => toggleSelectAll(attendees)}
                                                accent="purple"
                                                aria-label="Select all attendees on this page"
                                            />
                                        </th>
                                    )}
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Attendee</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Event</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Ticket</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Booking Date</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                                {attendees.map((a) => {
                                    const attendeeName = a.user
                                        ? `${a.user.profile?.firstName || ""} ${a.user.profile?.lastName || ""}`.trim()
                                        : `${a.attendee?.first_name || ""} ${a.attendee?.last_name || ""}`.trim();
                                    const attendeeEmail = a.user?.email || a.attendee?.email || "—";

                                    return (
                                        <tr
                                            key={a._id}
                                            className={`hover:bg-gray-50 dark:hover:bg-gray-750/50 transition ${
                                                isSelected(a._id) ? "bg-purple-50/40 dark:bg-purple-950/20" : ""
                                            }`}
                                        >
                                            {canManageStatus && (
                                                <td className="pl-5 pr-2 py-4">
                                                    <Checkbox
                                                        checked={isSelected(a._id)}
                                                        onChange={() => toggleSelect(a._id)}
                                                        accent="purple"
                                                        aria-label={`Select attendee ${attendeeName || attendeeEmail}`}
                                                    />
                                                </td>
                                            )}
                                            <td className="px-6 py-4">
                                                <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                                    {attendeeName || "Guest Attendee"}
                                                </div>
                                                <div className="text-sm text-gray-500 dark:text-gray-400">
                                                    {attendeeEmail}
                                                </div>
                                            </td>

                                            <td className="px-6 py-4 text-sm text-gray-800 dark:text-gray-200">{a.event?.title || "—"}</td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                <span>{a.ticket?.name || "Standard"}</span>
                                                {a.checkIn?.isCheckedIn && (
                                                    <span className="ml-2 inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                                                        Checked In
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-6 py-4">
                                                <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${
                                                    a.status === "confirmed"
                                                        ? "bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300"
                                                        : a.status === "pending"
                                                        ? "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-800 dark:text-yellow-300"
                                                        : "bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300"
                                                }`}>
                                                    {a.status}
                                                </span>
                                            </td>

                                            <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                                                {formatDate(a.createdAt)}
                                            </td>

                                            <td className="px-6 py-4 font-semibold text-gray-900 dark:text-gray-100 text-sm">
                                                {formatMoney({
                                                    amount: a.amountPaid || 0,
                                                    fromCurrency: a.currency || a.event?.originalCurrency || "INR",
                                                    toCurrency: currency,
                                                    locale: language,
                                                    allowZero: true,
                                                })}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <ConfirmDialog
                isOpen={pendingBulkAction === "cancel"}
                title={`Cancel ${selectedCount} Selected Booking(s)?`}
                message="Selected bookings will be marked as cancelled. Proceed?"
                variant="danger"
                confirmText="Cancel Bookings"
                cancelText="Keep"
                loading={bulkLoading}
                onConfirm={() => handleBulkAction("cancel")}
                onCancel={() => setPendingBulkAction(null)}
            />

            {/* Message Attendees Modal */}
            <Modal
                isOpen={messageModalOpen}
                onClose={() => {
                    if (!msgSending) {
                        setMessageModalOpen(false);
                        setMsgError("");
                    }
                }}
                title="Send Message to Attendees"
                subtitle={
                    selectedCount > 0
                        ? `Targeting ${selectedCount} selected attendee(s)`
                        : eventFilter
                        ? "Targeting attendees for the selected event filter"
                        : "Targeting all matching active attendees"
                }
                maxWidth="max-w-lg"
                loading={msgSending}
                footer={
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 w-full">
                        <button
                            type="button"
                            onClick={() => setMessageModalOpen(false)}
                            disabled={msgSending}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="organizer-message-attendees-form"
                            disabled={msgSending}
                            className="px-5 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition cursor-pointer disabled:opacity-50"
                        >
                            {msgSending ? "Sending..." : "Send Message"}
                        </button>
                    </div>
                }
            >
                <Form id="organizer-message-attendees-form" onSubmit={handleSendMessageSubmit} className="space-y-4">
                    {msgError && (
                        <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-lg text-xs font-medium">
                            {msgError}
                        </div>
                    )}
                    <Input
                        label="Subject *"
                        required
                        value={msgSubject}
                        onChange={(val) => setMsgSubject(val)}
                        placeholder="e.g. Gate Timing Update / Important Instructions"
                    />
                    <Textarea
                        label="Message Body *"
                        required
                        rows={4}
                        value={msgBody}
                        onChange={(val) => setMsgBody(val)}
                        placeholder="Write your announcement or instructions for attendees..."
                    />
                    <Checkbox
                        label="Also send an email copy to attendees with an email address"
                        checked={msgSendEmail}
                        onChange={(checked) => setMsgSendEmail(checked)}
                    />
                </Form>
            </Modal>
        </DataManagementLayout>
    );
}
