import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { getCategoryIcon, getCustomCategoryIconUrl } from "../utils/categoryIcons";
import { fetchCategories } from "../store/category/categorySlice";
import { buildEventUrl } from "../utils/routeUtils";
import {
  CATEGORY_SEARCH_THRESHOLD,
  filterCategoriesByQuery,
  filterPublicCategories,
} from "../utils/categoryUtils";
import { SearchInput } from "../ui";
import { usePageTitle } from "../hooks/usePageTitle";

export default function Categories() {
  usePageTitle("Categories");
  const dispatch = useDispatch();
  const { categories = [], loading } = useSelector((state) => state.categories);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    dispatch(fetchCategories());
  }, [dispatch]);

  const publicCategories = useMemo(
    () => filterPublicCategories(categories),
    [categories]
  );

  const showSearchBar = publicCategories.length > CATEGORY_SEARCH_THRESHOLD;

  const filteredCategories = useMemo(
    () => (showSearchBar ? filterCategoriesByQuery(publicCategories, searchQuery) : publicCategories),
    [publicCategories, searchQuery, showSearchBar]
  );

  return (
    <main className="bg-gray-50 dark:bg-gray-900 flex-1">
      <div className="max-w-7xl mx-auto px-6 py-16">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
            Browse by Category
          </h1>
          <p className="text-gray-500 dark:text-gray-400 mt-2">
            Discover events across all interests
          </p>
        </div>

        {/* Search Bar (shown when there are too many categories for easy scanning) */}
        {!loading && showSearchBar && (
          <div className="max-w-xl mx-auto mt-8">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              onSearch={setSearchQuery}
              placeholder="Search categories by name, topic, or tag..."
              size="md"
            />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center">
              Showing {filteredCategories.length} of {publicCategories.length} categories
            </p>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <p className="text-center mt-10 text-gray-500 dark:text-gray-400">
            Loading categories...
          </p>
        )}

        {/* Empty State (no categories at all) */}
        {!loading && publicCategories.length === 0 && (
          <p className="text-center mt-10 text-gray-500 dark:text-gray-400">
            No categories available.
          </p>
        )}

        {/* No Search Matches */}
        {!loading && publicCategories.length > 0 && filteredCategories.length === 0 && (
          <div className="text-center mt-12 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-8 max-w-md mx-auto shadow-xs">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
              No categories match "{searchQuery}".
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-purple-600 text-white hover:bg-purple-700 transition cursor-pointer"
            >
              Clear Search
            </button>
          </div>
        )}

        {!loading && filteredCategories.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6 mt-10">
            {filteredCategories.map((category) => {
              const customIconUrl = getCustomCategoryIconUrl(category);
              const Icon = getCategoryIcon(category);

              return (
                <Link
                  key={category._id || category.slug}
                  to={buildEventUrl({ category: category.slug })}
                  className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl p-6 text-center shadow-xs hover:shadow-lg hover:border-purple-200 dark:hover:border-purple-600/50 transition flex flex-col items-center justify-center group"
                >
                  <div className="w-12 h-12 mx-auto bg-purple-100 dark:bg-purple-900/40 group-hover:bg-purple-600 rounded-full mb-3 flex items-center justify-center transition-colors overflow-hidden">
                    {customIconUrl ? (
                      <img
                        src={customIconUrl}
                        alt={category.name}
                        className="w-8 h-8 object-contain rounded-full"
                      />
                    ) : (
                      <Icon size={22} className="text-purple-600 dark:text-purple-400 group-hover:text-white transition-colors" />
                    )}
                  </div>
                  <h4 className="font-semibold text-gray-900 dark:text-gray-100 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors line-clamp-1">
                    {category.name}
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {category.eventCount > 0 ? `${category.eventCount} Events` : "Explore Events"}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
