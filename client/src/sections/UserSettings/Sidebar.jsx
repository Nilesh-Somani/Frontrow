import { Link } from "react-router-dom";
import {
    FaUser,
    FaBuilding,
    FaCog,
    FaBell,
    FaCreditCard,
    FaLock,
} from "react-icons/fa";

export default function Sidebar({ user, activeTab, setActiveTab }) {
    if (!user) return null;

    const allAdminRoles = ["admin", "headAdmin"];
    const allRoles = ["user", "organizer", ...allAdminRoles];

    const tabs = [
        { id: "account", label: "Account & Preferences", icon: FaCog, roles: allRoles },
        { id: "notifications", label: "Notifications", icon: FaBell, roles: allRoles },
        { id: "billing", label: "Billing & Payments", icon: FaCreditCard, roles: ["user", "organizer"] },
        { id: "security", label: "Security", icon: FaLock, roles: allRoles },
    ];

    const visibleTabs = tabs.filter((tab) => tab.roles.includes(user.role));

    return (
        <>
            {/* Mobile Tab Selector */}
            <div className="block lg:hidden w-full mb-6">
                <div className="flex overflow-x-auto pb-2 gap-2 border-b border-gray-200 dark:border-gray-700 no-scrollbar">
                    {visibleTabs.map(tab => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                                    isActive
                                        ? "bg-purple-600 text-white shadow-xs"
                                        : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750"
                                }`}
                            >
                                <Icon size={14} />
                                <span>{tab.label}</span>
                            </button>
                        );
                    })}
                    <Link
                        to="/profile"
                        className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-teal-50 dark:hover:bg-teal-900/30 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                    >
                        <FaUser size={14} />
                        <span>Manage Profile</span>
                    </Link>
                    {user.role === "organizer" && (
                        <Link
                            to="/profile/section/organizer"
                            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-purple-50 dark:hover:bg-purple-900/30 hover:text-purple-700 dark:hover:text-purple-400 transition-colors"
                        >
                            <FaBuilding size={14} />
                            <span>Manage Organization</span>
                        </Link>
                    )}
                </div>
            </div>

            {/* Desktop Sidebar */}
            <aside className="hidden lg:block w-64 shrink-0">
                <div className="sticky top-24 max-h-[calc(100dvh-7.5rem)] max-h-[calc(100vh-7.5rem)] overflow-y-auto">
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                        <nav className="space-y-1">
                            {visibleTabs.map(tab => {
                                const Icon = tab.icon;
                                const isActive = activeTab === tab.id;

                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`w-full flex items-center px-4 py-3 rounded-lg text-left transition-colors cursor-pointer ${
                                            isActive
                                                ? "bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border-l-4 border-purple-500 font-semibold"
                                                : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/50 hover:text-gray-900 dark:hover:text-gray-200"
                                        }`}
                                    >
                                        <Icon className="mr-3 text-base" />
                                        <span className="font-medium">{tab.label}</span>
                                    </button>
                                );
                            })}
                        </nav>

                        {/* Profile & Identity Section */}
                        <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
                            <span className="px-4 text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-2">
                                Profile &amp; Identity
                            </span>
                            <div className="space-y-1">
                                <Link
                                    to="/profile"
                                    className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg text-left text-gray-700 dark:text-gray-300 hover:bg-teal-50 dark:hover:bg-teal-900/30 hover:text-teal-700 dark:hover:text-teal-400 transition-colors group"
                                >
                                    <div className="flex items-center">
                                        <FaUser className="mr-3 text-sm text-gray-400 dark:text-gray-500 group-hover:text-teal-600 dark:group-hover:text-teal-400" />
                                        <span className="text-sm font-medium">Manage Profile</span>
                                    </div>
                                    <span className="text-xs text-gray-400 dark:text-gray-500 group-hover:text-teal-600 dark:group-hover:text-teal-400">&rarr;</span>
                                </Link>

                                {user.role === "organizer" && (
                                    <Link
                                        to="/profile/section/organizer"
                                        className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg text-left text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-900/30 hover:text-purple-700 dark:hover:text-purple-400 transition-colors group"
                                    >
                                        <div className="flex items-center">
                                            <FaBuilding className="mr-3 text-sm text-gray-400 dark:text-gray-500 group-hover:text-purple-600 dark:group-hover:text-purple-400" />
                                            <span className="text-sm font-medium">Manage Organization</span>
                                        </div>
                                        <span className="text-xs text-gray-400 dark:text-gray-500 group-hover:text-purple-600 dark:group-hover:text-purple-400">&rarr;</span>
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </aside>
        </>
    );
}