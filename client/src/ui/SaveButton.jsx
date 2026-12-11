import Button from "./Button";

/**
 * Primary form save action button built atop the shared `Button` component.
 */
export default function SaveButton({
    children = "Save Changes",
    onClick,
    loading = false,
    disabled = false,
    type = "button",
    className = "",
}) {
    return (
        <Button
            type={type}
            variant="indigo"
            size="md"
            onClick={onClick}
            loading={loading}
            loadingText="Saving..."
            disabled={disabled}
            className={`px-6 ${className}`}
        >
            {children}
        </Button>
    );
}
