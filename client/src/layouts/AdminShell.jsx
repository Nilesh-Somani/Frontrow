import { useState } from "react";
import { useSelector } from "react-redux";
import AdminSidebar from "../components/admin/AdminSidebar";
import AdminCategoriesModal from "../components/admin/AdminCategoriesModal";
import { hasPermission } from "../utils/permissions";

/**
 * Shared persistent shell for Admin & Head Admin console pages.
 * Renders the responsive AdminSidebar (sticky left column on desktop, scrollable pill bar on mobile)
 * alongside a flexible main content slot.
 */
export default function AdminShell({
    children,
    counts = null,
    onOpenCategories = null,
    onCategoriesUpdated = null,
}) {
    const currentUser = useSelector((state) => state.auth.user);
    const canManageCategories = hasPermission(currentUser, "categories_manage");
    const [internalCategoriesOpen, setInternalCategoriesOpen] = useState(false);

    const handleOpenCategories = onOpenCategories
        ? onOpenCategories
        : canManageCategories
        ? () => setInternalCategoriesOpen(true)
        : null;

    return (
        <div className="flex-1 flex flex-col lg:flex-row min-w-0 bg-gray-50 dark:bg-gray-900">
            <AdminSidebar
                counts={counts}
                onOpenCategories={handleOpenCategories}
            />

            <div className="flex-1 min-w-0 flex flex-col">
                {children}
            </div>

            {/* Fallback Categories modal when the wrapped page doesn't manage its own */}
            {!onOpenCategories && canManageCategories && (
                <AdminCategoriesModal
                    isOpen={internalCategoriesOpen}
                    onClose={() => setInternalCategoriesOpen(false)}
                    onUpdated={onCategoriesUpdated || undefined}
                />
            )}
        </div>
    );
}
