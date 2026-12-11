import { useState, useRef, useId, useEffect, useMemo, forwardRef } from "react";
import { FileIcon } from "../components/Icon";
import FormFieldError from "./FormFieldError";

function formatFileSize(bytes) {
    if (!bytes || Number.isNaN(Number(bytes))) return "";
    const kb = bytes / 1024;
    if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
}

function isImageFile(file) {
    if (!file) return false;
    if (typeof file === "string") {
        return /\.(jpg|jpeg|png|webp|gif|svg)(\?.*)?$/i.test(file) || file.startsWith("data:image/");
    }
    return Boolean(file.type?.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name || ""));
}

/**
 * Global Customizable & Accessible FileUpload Component
 *
 * Replaces native visible `<input type="file">` controls ("Choose File | No file chosen")
 * with a project-themed drag-and-drop / browse card, thumbnail & document preview chips,
 * individual file remove buttons, and custom `<FormFieldError />` validation notification.
 */
const FileUpload = forwardRef(function FileUpload(
    {
        label,
        description,
        helperText = "",
        error = "",
        accept,
        multiple = false,
        maxFiles = 6,
        required = false,
        requiredMessage = "",
        disabled = false,
        value,
        existingFiles = [],
        onRemoveExisting,
        showPreviews = true,
        onChange,
        onInvalid,
        icon: CustomIcon = FileIcon,
        buttonLabel,
        placeholder,
        id,
        name,
        className = "",
        labelClassName = "",
    },
    forwardedRef
) {
    const generatedId = useId();
    const inputId = id || (name ? `file-${name}` : `fileupload-${generatedId}`);
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    const inputRef = useRef(null);
    const [internalFiles, setInternalFiles] = useState([]);
    const [isDragging, setIsDragging] = useState(false);
    const [validationError, setValidationError] = useState("");
    const [previewUrls, setPreviewUrls] = useState([]);

    const isControlled = value !== undefined;
    const files = useMemo(() => {
        if (!isControlled) return internalFiles;
        if (Array.isArray(value)) return value;
        return value ? [value] : [];
    }, [isControlled, value, internalFiles]);

    const normalizedExisting = Array.isArray(existingFiles)
        ? existingFiles.filter(Boolean)
        : existingFiles
        ? [existingFiles]
        : [];

    const totalCount = files.length + normalizedExisting.length;
    const activeError = error || validationError;

    // Manage object URLs for local File image thumbnails
    useEffect(() => {
        if (!showPreviews) {
            setPreviewUrls([]);
            return;
        }
        const urls = files.map((f) => (f instanceof File && isImageFile(f) ? URL.createObjectURL(f) : null));
        setPreviewUrls(urls);
        return () => {
            urls.forEach((u) => {
                if (u) URL.revokeObjectURL(u);
            });
        };
    }, [files, showPreviews]);

    const syncNativeInputFiles = (nextList) => {
        try {
            if (inputRef.current && typeof DataTransfer !== "undefined") {
                const dt = new DataTransfer();
                nextList.forEach((f) => {
                    if (f instanceof File) dt.items.add(f);
                });
                inputRef.current.files = dt.files;
            }
        } catch {
            // Non-blocking fallback
        }
    };

    const handleFilesSelected = (fileList, event) => {
        const picked = Array.from(fileList || []);
        if (picked.length === 0) return;

        let nextFiles;
        if (multiple) {
            const combined = [...files, ...picked];
            // Deduplicate by name + size
            const seen = new Set();
            nextFiles = combined
                .filter((f) => {
                    const key = `${f.name}-${f.size}`;
                    if (seen.has(key)) return false;
                    seen.add(key);
                    return true;
                })
                .slice(0, Math.max(1, maxFiles - normalizedExisting.length));
        } else {
            nextFiles = [picked[0]];
        }

        if (!isControlled) setInternalFiles(nextFiles);
        syncNativeInputFiles(nextFiles);
        if (nextFiles.length > 0 && validationError) {
            setValidationError("");
        }
        onChange?.(multiple ? nextFiles : nextFiles[0] || null, event);
    };

    const handleRemoveFileAt = (idx, e) => {
        e.stopPropagation();
        if (disabled) return;
        const nextFiles = files.filter((_, i) => i !== idx);
        if (!isControlled) setInternalFiles(nextFiles);
        syncNativeInputFiles(nextFiles);
        if (nextFiles.length === 0 && inputRef.current) {
            inputRef.current.value = "";
        }
        onChange?.(multiple ? nextFiles : nextFiles[0] || null, e);
    };

    const handleClearFiles = (e) => {
        e.stopPropagation();
        if (disabled) return;
        if (!isControlled) setInternalFiles([]);
        if (inputRef.current) {
            inputRef.current.value = "";
        }
        onChange?.(multiple ? [] : null, e);
    };

    const handleInvalid = (e) => {
        e.preventDefault();
        const cleanLbl = String(label || name || "Document")
            .replace(/\s*\*$/, "")
            .trim();
        setValidationError(
            requiredMessage || `Please upload ${cleanLbl.toLowerCase()}`
        );
        onInvalid?.(e);
    };

    const resolvedButtonLabel =
        buttonLabel || (multiple ? "Browse Files" : "Browse File");
    const resolvedPlaceholder =
        placeholder ||
        (multiple
            ? "Drag & drop files here, or click to browse"
            : "Drag & drop a file here, or click to browse");

    return (
        <div
            data-custom-field="fileupload"
            className={`w-full max-w-full min-w-0 ${className}`.trim()}
        >
            {label && (
                <label
                    htmlFor={inputId}
                    className={
                        labelClassName ||
                        "flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 cursor-pointer"
                    }
                >
                    {CustomIcon && <CustomIcon size={16} />}
                    <span>
                        {String(label).replace(/\s*\*$/, "")}
                        {(required || String(label).trim().endsWith("*")) && (
                            <span className="text-red-500 ml-1">*</span>
                        )}
                    </span>
                </label>
            )}

            {description && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">
                    {description}
                </p>
            )}

            <div className="relative w-full">
                {/* Visually hidden file input synchronized for native FormData submission */}
                <input
                    ref={(node) => {
                        inputRef.current = node;
                        if (typeof forwardedRef === "function") forwardedRef(node);
                        else if (forwardedRef) forwardedRef.current = node;
                    }}
                    id={inputId}
                    name={name}
                    type="file"
                    accept={accept}
                    multiple={multiple}
                    required={required && totalCount === 0}
                    disabled={disabled}
                    onChange={(e) => handleFilesSelected(e.target.files, e)}
                    onInvalid={handleInvalid}
                    aria-invalid={Boolean(activeError)}
                    aria-describedby={
                        activeError
                            ? errorId
                            : helperText
                            ? helperId
                            : undefined
                    }
                    className="sr-only pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
                />

                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        if (!disabled) setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        if (disabled) return;
                        if (e.dataTransfer?.files?.length) {
                            handleFilesSelected(e.dataTransfer.files, e);
                        }
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg border transition-all duration-150 flex items-center justify-between gap-3 ${
                        activeError
                            ? "border-red-400 dark:border-red-700 bg-red-50/30 dark:bg-red-950/20 focus-within:ring-2 focus-within:ring-red-200 dark:focus-within:ring-red-900/30"
                            : isDragging
                            ? "border-purple-600 dark:border-purple-400 bg-purple-50/50 dark:bg-purple-950/30 ring-2 ring-purple-100 dark:ring-purple-900/40"
                            : "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 hover:border-purple-400 dark:hover:border-purple-500 focus-within:border-purple-600 focus-within:ring-2 focus-within:ring-purple-100 dark:focus-within:ring-purple-900/40"
                    } ${
                        disabled
                            ? "opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-800"
                            : ""
                    }`}
                >
                    <button
                        type="button"
                        disabled={disabled}
                        aria-label={`Upload ${label || name || "file"}`}
                        onClick={() => !disabled && inputRef.current?.click()}
                        className={`flex items-center gap-2.5 min-w-0 flex-1 text-left focus:outline-hidden ${
                            disabled ? "cursor-not-allowed" : "cursor-pointer"
                        }`}
                    >
                        <span className="shrink-0 inline-flex items-center px-3 py-1 rounded-md text-xs font-semibold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            {resolvedButtonLabel}
                        </span>
                        <span
                            className={`text-xs truncate ${
                                totalCount > 0
                                    ? "text-gray-900 dark:text-gray-100 font-medium"
                                    : "text-gray-400 dark:text-gray-500"
                            }`}
                        >
                            {totalCount === 0
                                ? resolvedPlaceholder
                                : totalCount === 1 && files.length === 1
                                ? `${files[0].name} (${formatFileSize(files[0].size)})`
                                : `${totalCount} file${totalCount === 1 ? "" : "s"} attached`}
                        </span>
                    </button>

                    {files.length > 0 && !disabled && (
                        <button
                            type="button"
                            onClick={handleClearFiles}
                            aria-label={`Remove all selected ${label || "files"}`}
                            className="shrink-0 text-xs font-semibold text-gray-400 hover:text-red-600 dark:hover:text-red-400 px-1.5 py-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                        >
                            ✕
                        </button>
                    )}
                </div>
            </div>

            {/* File / Multi-Photo Preview Chips & Individual Remove Buttons */}
            {showPreviews && totalCount > 0 && (
                <div className={`mt-2.5 ${multiple ? "grid grid-cols-2 sm:grid-cols-3 gap-2.5" : "space-y-1.5"}`}>
                    {normalizedExisting.map((url, idx) => {
                        const isImg = isImageFile(url);
                        const shortName = String(url).split("/").pop()?.split("?")[0] || `Saved file ${idx + 1}`;
                        return isImg ? (
                            <div
                                key={`existing-${idx}-${url}`}
                                className="relative group rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 aspect-video"
                            >
                                <img src={url} alt={shortName} className="w-full h-full object-cover" />
                                <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px]">
                                    Saved
                                </span>
                                {onRemoveExisting && !disabled && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onRemoveExisting(idx);
                                        }}
                                        aria-label={`Remove saved ${shortName}`}
                                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600/90 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center shadow cursor-pointer"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div
                                key={`existing-${idx}-${url}`}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/30 text-xs"
                            >
                                <a
                                    href={url}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="truncate text-teal-800 dark:text-teal-200 font-medium hover:underline"
                                >
                                    ✓ {shortName}
                                </a>
                                {onRemoveExisting && !disabled && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onRemoveExisting(idx);
                                        }}
                                        aria-label={`Remove saved ${shortName}`}
                                        className="shrink-0 text-red-500 hover:text-red-700 dark:text-red-400 font-bold px-1.5 py-0.5 rounded hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                        );
                    })}

                    {files.map((file, idx) => {
                        const preview = previewUrls[idx];
                        return preview ? (
                            <div
                                key={`file-${idx}-${file.name}-${file.size}`}
                                className="relative group rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 aspect-video"
                            >
                                <img src={preview} alt={file.name} className="w-full h-full object-cover" />
                                <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-black/55 text-white text-[10px] truncate">
                                    {file.name}
                                </div>
                                {!disabled && (
                                    <button
                                        type="button"
                                        onClick={(e) => handleRemoveFileAt(idx, e)}
                                        aria-label={`Remove ${file.name}`}
                                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600/90 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center shadow cursor-pointer"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div
                                key={`file-${idx}-${file.name}-${file.size}`}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs"
                            >
                                <span className="truncate text-gray-800 dark:text-gray-200 font-medium">
                                    {file.name} ({formatFileSize(file.size)})
                                </span>
                                {!disabled && (
                                    <button
                                        type="button"
                                        onClick={(e) => handleRemoveFileAt(idx, e)}
                                        aria-label={`Remove ${file.name}`}
                                        className="shrink-0 text-red-500 hover:text-red-700 dark:text-red-400 font-bold px-1.5 py-0.5 rounded hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {activeError && <FormFieldError id={errorId} message={activeError} />}

            {!activeError && helperText && (
                <p
                    id={helperId}
                    className="text-xs text-gray-500 dark:text-gray-400 mt-1"
                >
                    {helperText}
                </p>
            )}
        </div>
    );
});

export default FileUpload;
