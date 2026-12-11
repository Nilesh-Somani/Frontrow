import { forwardRef } from "react";
import Dropdown from "../components/Dropdown";

/**
 * Standard Form Select Component
 * Backed by the project-wide custom Dropdown component.
 * Replaces native HTML select elements with searchable, viewport-aware, keyboard-accessible Dropdown.
 */
const Select = forwardRef(function Select(
    {
        label,
        description,
        value,
        onChange,
        options = [],
        disabled = false,
        required = false,
        error = "",
        placeholder = "Select an option",
        className = "",
        id,
        name,
        icon = null,
        variant = "form",
        searchable = false,
        ...rest
    },
    ref
) {
    return (
        <Dropdown
            ref={ref}
            label={label}
            description={description}
            value={value}
            onChange={onChange}
            options={options}
            disabled={disabled}
            required={required}
            error={error}
            placeholder={placeholder}
            className={className}
            id={id}
            name={name}
            icon={icon}
            variant={variant}
            searchable={searchable || options.length > 15}
            width="w-full"
            {...rest}
        />
    );
});

export default Select;