import Modal from "./Modal";

/**
 * Accessible, customizable modal dialog matching the project design system.
 * Replaces browser-native alert(), confirm(), prompt().
 * Powered by shared Modal component for guaranteed viewport bounding and responsive layout.
 *
 * Supported variants: 'danger' | 'warning' | 'info' | 'success' | 'confirmation'
 */
export default function ConfirmDialog({
    isOpen = false,
    title = "Confirm Action",
    message = "",
    children,
    confirmText = "Confirm",
    cancelText = "Cancel",
    variant = "confirmation", // 'danger' | 'warning' | 'info' | 'success' | 'confirmation'
    onConfirm,
    onCancel,
    onClose,
    loading = false,
    disabled = false,
    showCancel = true,
    closeOnOverlayClick = true,
    closeOnEscape = true,
    overlayClassName = "",
    containerClassName = "",
    headerClassName = "",
    titleClassName = "",
    messageClassName = "",
    contentClassName = "",
    actionsClassName = "",
    confirmButtonClassName = "",
    cancelButtonClassName = "",
}) {
    const handleClose = onCancel || onClose;

    const variantStyles = {
        danger: {
            iconBg: "bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400",
            icon: (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
            ),
            confirmBtn: "bg-red-600 hover:bg-red-700 text-white focus:ring-red-400",
        },
        warning: {
            iconBg: "bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400",
            icon: (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
            ),
            confirmBtn: "bg-amber-600 hover:bg-amber-700 text-white focus:ring-amber-400",
        },
        success: {
            iconBg: "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400",
            icon: (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
            ),
            confirmBtn: "bg-emerald-600 hover:bg-emerald-700 text-white focus:ring-emerald-400",
        },
        info: {
            iconBg: "bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400",
            icon: (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
            ),
            confirmBtn: "bg-blue-600 hover:bg-blue-700 text-white focus:ring-blue-400",
        },
        confirmation: {
            iconBg: "bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400",
            icon: (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
            ),
            confirmBtn: "bg-purple-600 hover:bg-purple-700 text-white focus:ring-purple-400",
        },
    };

    const currentVariant = variantStyles[variant] || variantStyles.confirmation;

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            loading={loading}
            closeOnOverlayClick={closeOnOverlayClick}
            closeOnEscape={closeOnEscape}
            showCloseButton={!loading}
            overlayClassName={overlayClassName}
            className={containerClassName}
            ariaLabelledBy="confirm-dialog-title"
            ariaDescribedBy={message ? "confirm-dialog-description" : undefined}
            customHeader={
                <div className={`shrink-0 p-5 sm:p-6 pb-4 border-b border-gray-100 dark:border-gray-750 flex items-start gap-4 bg-white dark:bg-gray-850 z-10 ${headerClassName}`}>
                    <div className={`shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center ${currentVariant.iconBg}`}>
                        {currentVariant.icon}
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                        <h3 id="confirm-dialog-title" className={`text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100 leading-snug ${titleClassName}`}>
                            {title}
                        </h3>
                    </div>
                    {!loading && (
                        <button
                            type="button"
                            onClick={handleClose}
                            className="text-gray-400 dark:text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-750 transition-colors shrink-0 cursor-pointer"
                            aria-label="Close dialog"
                            data-modal-close="true"
                        >
                            <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                            </svg>
                        </button>
                    )}
                </div>
            }
            bodyClassName={`space-y-3 ${contentClassName}`}
            footer={
                <div className={`flex flex-col-reverse sm:flex-row sm:justify-end gap-3 w-full ${actionsClassName}`}>
                    {showCancel && (
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={loading || disabled}
                            className={`px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750 focus:outline-none focus:ring-2 focus:ring-purple-400 transition-colors disabled:opacity-50 cursor-pointer text-center ${cancelButtonClassName}`}
                        >
                            {cancelText}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={loading || disabled}
                        data-autofocus={variant === "danger" ? "false" : "true"}
                        className={`inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-semibold shadow-xs focus:outline-none focus:ring-2 transition-all disabled:opacity-50 cursor-pointer ${currentVariant.confirmBtn} ${confirmButtonClassName}`}
                    >
                        {loading ? (
                            <>
                                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                </svg>
                                Processing...
                            </>
                        ) : (
                            confirmText
                        )}
                    </button>
                </div>
            }
        >
            {message && (
                <p id="confirm-dialog-description" className={`text-sm text-gray-600 dark:text-gray-300 leading-relaxed ${messageClassName}`}>
                    {message}
                </p>
            )}
            {children}
        </Modal>
    );
}
