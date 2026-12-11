export default function StatusTabs({
    value,
    onChange,
    tabs = [],
}) {
    if (!tabs.length) return null;

    return (
        <div className="flex gap-2 flex-wrap">
            {tabs.map((tab) => {
                const isAllTab = tab.value === "all" || tab.value === "";
                const isSelected = value === tab.value || ((!value || value === "all") && isAllTab);

                return (
                    <button
                        key={tab.value}
                        type="button"
                        onClick={() => {
                            if (isSelected && !isAllTab) {
                                onChange("all");
                            } else {
                                onChange(tab.value);
                            }
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition cursor-pointer ${
                            isSelected
                                ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                                : "bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-600"
                        }`}
                    >
                        {tab.label}
                    </button>
                );
            })}
        </div>
    );
}