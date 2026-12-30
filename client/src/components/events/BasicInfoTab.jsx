import CardPreview from "./CardPreview";
import CoverPreview from "./CoverPreview";
import UploadBox from "./UploadBox";
import CategorySelector from "./CategorySelector";
import { Input, Textarea } from "../../ui";

const BasicInfoTab = ({
    errors, clearError, registerField,
    title, setTitle,
    selectedCategoryIds, setSelectedCategoryIds,
    tags, setTags,
    description, setDescription,
    highlights, setHighlights,
    highlightInput, setHighlightInput,
    setCardImage, cardPreview, setCardPreview,
    setCoverImage, coverPreview, setCoverPreview,
    cardUploading, setCardUploading,
    coverUploading, setCoverUploading,
    allCategories, availableTags,
    handleSingleImage,
    removeCardImage, removeCoverImage,
    cardInputRef, coverInputRef,
    date, locationName
}) => {
    return (
        <div className="space-y-5">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4">Basic Information</h2>

            <div ref={registerField("title")}>
                <Input
                    label="Event Title *"
                    size="lg"
                    value={title}
                    error={errors.title ? "Event title is required" : ""}
                    onChange={(val) => {
                        setTitle(val);
                        if (val.trim()) clearError("title");
                    }}
                    placeholder="Enter event title"
                />
            </div>

            <div ref={registerField("categories")}>
                <CategorySelector
                    categories={allCategories}
                    selectedValues={selectedCategoryIds}
                    onChange={(nextIds) => {
                        setSelectedCategoryIds(nextIds);
                        if (nextIds.length > 0) clearError("categories");
                    }}
                    valueKey="_id"
                    allowEventScope={true}
                    hasError={Boolean(errors.categories)}
                    label="Category *"
                    helperText="Select one or more single-type categories, or add a custom category scoped to your organizer account or this event."
                />
                {errors.categories && (
                    <p className="mt-1.5 text-sm text-red-500">
                        Please select at least one category
                    </p>
                )}
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Tags (Optional)
                </label>

                {availableTags.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Select categories to see available tags
                    </p>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {availableTags.map(tag => {
                            const active = tags.includes(tag);

                            return (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() =>
                                        setTags(prev =>
                                            active ? prev.filter(t => t !== tag) : [...prev, tag]
                                        )
                                    }
                                    className={`px-3 py-1 rounded-full text-sm border transition cursor-pointer ${active ? "bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700" : "border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:border-purple-400 dark:hover:border-purple-500"} `}
                                >
                                    {tag}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            <div ref={registerField("description")}>
                <Textarea
                    label="Event Description *"
                    rows={5}
                    value={description}
                    error={errors.description ? "Event description is required" : ""}
                    onChange={(val) => {
                        setDescription(val);
                        if (val.trim()) clearError("description");
                    }}
                    placeholder="Describe your event..."
                />
            </div>

            <div>
                <Textarea
                    label="Event Highlights"
                    placeholder="Write one highlight and press Add (full sentences allowed)"
                    value={highlightInput}
                    onChange={(val) => setHighlightInput(val)}
                    rows={3}
                />

                <button
                    type="button"
                    onClick={() => {
                        if (!highlightInput.trim()) return;
                        setHighlights(prev => [...prev, highlightInput.trim()]);
                        setHighlightInput("");
                    }}
                    className="mt-2 text-sm font-medium text-purple-600 dark:text-purple-400 cursor-pointer"
                >
                    + Add Highlight
                </button>

                {highlights.length > 0 && (
                    <ul className="mt-3 space-y-2">
                        {highlights.map((h, i) => (
                            <li
                                key={i}
                                className="flex items-start justify-between bg-purple-50 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-800 rounded-lg px-3 py-2 text-sm text-purple-800 dark:text-purple-200"
                            >
                                <span className="pr-4">{h}</span>

                                <button
                                    type="button"
                                    onClick={() =>
                                        setHighlights(prev => prev.filter((_, idx) => idx !== i))
                                    }
                                    className="text-purple-500 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 font-medium cursor-pointer"
                                >
                                    ✕
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <div ref={registerField("cardImage")}>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Card Image (Required)
                    </label>

                    {cardPreview ? (
                        <CardPreview
                            image={cardPreview}
                            title={title}
                            date={date}
                            location={locationName}
                            onRemove={removeCardImage}
                            removable={true}
                            reviewTab={false}
                        />
                    ) : (
                        <>
                            <input
                                type="file"
                                accept="image/*"
                                tabIndex={-1}
                                aria-hidden="true"
                                className="sr-only pointer-events-none"
                                ref={cardInputRef}
                                onChange={(e) => {
                                    const file = e.target.files[0];
                                    if (!file) return;
                                    handleSingleImage(file, setCardImage, setCardPreview, setCardUploading, "cardImage");
                                }}
                            />
                            {cardUploading ? (
                                <div className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg">
                                    <p className="text-gray-600 dark:text-gray-300 mb-2">Uploading...</p>
                                    <div className="loader border-t-4 border-purple-600 w-8 h-8 rounded-full animate-spin"></div>
                                </div>
                            ) : (
                                <UploadBox
                                    hasError={errors.cardImage}
                                    label="Upload card image"
                                    onClick={() => cardInputRef.current.click()}
                                />
                            )}
                        </>
                    )}
                </div>

                <div ref={registerField("coverImage")}>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Cover Image (Required – Hero Banner)
                    </label>

                    {coverPreview ? (
                        <CoverPreview
                            image={coverPreview}
                            title={title}
                            date={date}
                            location={locationName}
                            onRemove={removeCoverImage}
                            removable={true}
                            reviewTab={false}
                        />
                    ) : (
                        <>
                            <input ref={coverInputRef} type="file" accept="image/*" tabIndex={-1} aria-hidden="true" className="sr-only pointer-events-none" onChange={(e) => {
                                const file = e.target.files[0];
                                if (!file) return;
                                handleSingleImage(file, setCoverImage, setCoverPreview, setCoverUploading, "coverImage");
                            }} />
                            {coverUploading ? (
                                <div className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg">
                                    <p className="text-gray-600 dark:text-gray-300 mb-2">Uploading...</p>
                                    <div className="loader border-t-4 border-purple-600 w-8 h-8 rounded-full animate-spin"></div>
                                </div>
                            ) : (
                                <UploadBox
                                    hasError={errors.coverImage}
                                    label="Upload cover image"
                                    onClick={() => coverInputRef.current.click()}
                                />
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default BasicInfoTab;