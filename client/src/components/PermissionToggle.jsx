import Toggle from "../ui/Toggle";

export default function PermissionToggle({
    checked = false,
    onChange,
    disabled = false,
    size = "md",
    ariaLabel,
    className = "",
}) {
    return (
        <Toggle
            size={size}
            checked={checked}
            onChange={onChange}
            disabled={disabled}
            ariaLabel={ariaLabel}
            className={className}
        />
    );
}
