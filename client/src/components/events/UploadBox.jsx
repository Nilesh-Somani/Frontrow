import { ImageIcon } from "../Icon";

const UploadBox = ({ hasError, label, onClick }) => (
    <div className={`border-2 border-dashed ${ hasError ? "border-red-500" : "border-gray-300 dark:border-gray-700"} bg-gray-50/50 dark:bg-gray-800/40 rounded-lg p-6 text-center`}>
        <ImageIcon className="mx-auto text-gray-400 dark:text-gray-500 mb-2" />
        <p className="text-gray-600 dark:text-gray-300 mb-2">{label}</p>

        <button
            type="button"
            onClick={onClick}
            className="rounded-lg border-2 border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 px-4 py-2 text-sm hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 dark:hover:text-white cursor-pointer transition"
        >
            Choose Image
        </button>
    </div>
);

export default UploadBox;