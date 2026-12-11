import { forwardRef } from "react";
import { SearchOutlineIcon } from "../components/Icon";
import Tooltip from "./Tooltip";

const SearchInput = forwardRef(function SearchInput(
    {
        value,
        onChange,
        onSearch,
        onClear,
        variant = "default",
        placeholder = "Search events, categories, organizers...",
        disabled = false,
        className = "",
        autoFocus = false,
        size = "md", // sm, md, lg
        ...rest
    },
    ref
) {
    const handleKeyDown = (e) => {
        if (e.key === "Enter") {
            onSearch?.(value);
        }
    };

    const handleClear = () => {
        onChange?.("");
        onSearch?.("");
        onClear?.();
    };

    const sizeClasses = {
        sm: "py-1.5 pl-9 pr-8 text-xs",
        md: "py-2.5 pl-10 pr-9 text-sm",
        lg: "py-3.5 pl-12 pr-10 text-base",
    }[size] || "py-2.5 pl-10 pr-9 text-sm";

    const iconSize = size === "sm" ? 15 : size === "lg" ? 20 : 18;
    const variantSurface =
        variant === "admin"
            ? "bg-gray-50/70 dark:bg-gray-900"
            : "bg-white dark:bg-gray-900";

    return (
        <div className={`relative w-full ${className}`}>
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 dark:text-gray-500">
                <SearchOutlineIcon size={iconSize} />
            </div>

            <input
                ref={ref}
                type="text"
                value={value ?? ""}
                onChange={(e) => onChange?.(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                disabled={disabled}
                autoFocus={autoFocus}
                className={`
                    w-full rounded-lg border border-gray-300 dark:border-gray-750 ${variantSurface}
                    text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500
                    transition-all duration-150
                    focus:border-purple-600 dark:focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40
                    ${disabled ? "bg-gray-100 dark:bg-gray-800 cursor-not-allowed opacity-75" : ""}
                    ${sizeClasses}
                `}
                {...rest}
            />

            {value && !disabled && (
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                    <Tooltip content="Clear search" variant="default" placement="top">
                        <button
                            type="button"
                            onClick={handleClear}
                            aria-label="Clear search"
                            className="flex items-center text-gray-400 dark:text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                        >
                            <span className="w-5 h-5 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-sm font-semibold">
                                ×
                            </span>
                        </button>
                    </Tooltip>
                </div>
            )}
        </div>
    );
});

export default SearchInput;
