import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    ExportIcon,
    UserGroupIcon,
    ConfirmedIcon,
    PendingIcon,
    CancelledIcon,
} from "../components/Icon";
import DataManagementLayout from "../layouts/DataManagementLayout";
import AdminShell from "../layouts/AdminShell";
import StatCard from "../components/StatCard";
import { fetchAllAttendees } from "../store/admin/adminAttendeesSlice";
import { usePageTitle } from "../hooks/usePageTitle";
import { usePreferences } from "../hooks/usePreferences";
import { formatMoney } from "../utils/currency";

export default function AdminAttendeeManagement() {
    usePageTitle("Attendee Oversight");
    const dispatch = useDispatch();
    const { currency, language, formatDate } = usePreferences();

    const { attendees = [], stats: serverStats, loading, error } = useSelector(
        (state) => state.adminAttendees || {}
    );

    /* ---------------- FILTER STATES ---------------- */
    const [search, setSearch] = useState("");
    const [eventFilter, setEventFilter] = useState("");
    const [sortBy, setSortBy] = useState("date");
    const [statusTab, setStatusTab] = useState("");

    /* ---------------- FETCH ---------------- */
    useEffect(() => {
        dispatch(fetchAllAttendees());
    }, [dispatch]);

    const eventFilterOptions = useMemo(() => {
        const titles = Array.from(
            new Set(attendees.map((a) => a.eventTitle).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b));
        return [
            { label: "All Events", value: "" },
            ...titles.map((title) => ({ label: title, value: title })),
        ];
    }, [attendees]);

    /* ---------------- FILTER + SORT ---------------- */
    const filteredAttendees = useMemo(() => {
        let data = [...attendees];

        if (search) {
            const q = search.toLowerCase();
            data = data.filter(
                (a) =>
                    a.name?.toLowerCase().includes(q) ||
                    a.email?.toLowerCase().includes(q)
            );
        }

        if (eventFilter) {
            data = data.filter((a) => a.eventTitle === eventFilter);
        }

        if (statusTab) {
            data = data.filter((a) => a.status === statusTab);
        }

        if (sortBy === "date") {
            data.sort(
                (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
            );
        }

        if (sortBy === "amount") {
            data.sort((a, b) => (b.amount || 0) - (a.amount || 0));
        }

        return data;
    }, [attendees, search, eventFilter, statusTab, sortBy]);

    /* ---------------- STATS ---------------- */
    const stats = useMemo(() => {
        if (serverStats?.total) return serverStats;
        const total = attendees.length;
        const confirmed = attendees.filter((a) => a.status === "confirmed").length;
        const pending = attendees.filter((a) => a.status === "pending").length;
        const cancelled = attendees.filter((a) => a.status === "cancelled").length;

        return { total, confirmed, pending, cancelled };
    }, [attendees, serverStats]);

    /* ---------------- EXPORT ---------------- */
    const handleExport = () => {
        const rows = filteredAttendees.map((a) => ({
            ID: a._id,
            Name: a.name,
            Email: a.email,
            Event: a.eventTitle,
            Status: a.status,
            Amount: formatMoney({
                amount: Number(a.amount) || 0,
                fromCurrency: a.currency || "INR",
                toCurrency: currency,
                locale: language,
                allowZero: true,
            }),
            Date: formatDate(a.createdAt),
        }));
        const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
            JSON.stringify(rows, null, 2)
        )}`;
        const downloadAnchor = document.createElement("a");
        downloadAnchor.setAttribute("href", jsonString);
        downloadAnchor.setAttribute("download", `attendees_${Date.now()}.json`);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
    };

    /* ---------------- STATES ---------------- */
    if (loading) {
        return (
            <AdminShell>
                <p className="pt-20 text-center text-gray-600 dark:text-gray-400">Loading attendees...</p>
            </AdminShell>
        );
    }

    if (error) {
        return (
            <AdminShell>
                <p className="pt-20 text-center text-red-600 dark:text-red-400">
                    {error}
                </p>
            </AdminShell>
        );
    }

    return (
        <DataManagementLayout
            adminShell
            title="Attendee Management"
            description="Monitor and manage attendees across all platform events"
            actions={
                <button
                    type="button"
                    onClick={handleExport}
                    className="border-2 border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 dark:hover:text-white px-6 py-3 rounded-lg flex items-center gap-2 font-medium transition cursor-pointer"
                >
                    <ExportIcon size={20} />
                    Export Data
                </button>
            }
            stats={
                <>
                    <StatCard icon={<UserGroupIcon />} label="Total Attendees" value={stats.total} color="blue" />
                    <StatCard icon={<ConfirmedIcon />} label="Confirmed" value={stats.confirmed} color="green" />
                    <StatCard icon={<PendingIcon />} label="Pending" value={stats.pending} color="yellow" />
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
                    { label: "Date", value: "date" },
                    { label: "Amount", value: "amount" },
                ],

                statusValue: statusTab,
                onStatusChange: setStatusTab,
                statusTabs: [
                    { label: "Confirmed", value: "confirmed" },
                    { label: "Pending", value: "pending" },
                    { label: "Cancelled", value: "cancelled" },
                ],
            }}
        >
            {filteredAttendees.length === 0 ? (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-8 text-center text-gray-600 dark:text-gray-400">
                    No attendees found.
                </div>
            ) : (
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                        <thead className="bg-gray-50 dark:bg-gray-750">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Attendee</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Event</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Amount</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Date</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-gray-200 dark:divide-gray-700 bg-white dark:bg-gray-800">
                            {filteredAttendees.map((a) => (
                                <tr key={a._id} className="hover:bg-gray-50 dark:hover:bg-gray-750/50">
                                    <td className="px-6 py-4">
                                        <div className="font-medium text-gray-900 dark:text-gray-100">{a.name}</div>
                                        <div className="text-sm text-gray-500 dark:text-gray-400">{a.email}</div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-800 dark:text-gray-200">{a.eventTitle}</td>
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
                                    <td className="px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100">
                                        {formatMoney({
                                            amount: Number(a.amount) || 0,
                                            fromCurrency: a.currency || "INR",
                                            toCurrency: currency,
                                            locale: language,
                                            allowZero: true,
                                        })}
                                    </td>
                                    <td className="px-6 py-4 text-xs text-gray-500 dark:text-gray-400">
                                        {formatDate(a.createdAt)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        </table>
                    </div>
                </div>
            )}
        </DataManagementLayout>
    );
}
