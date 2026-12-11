import { createContext } from "react";

const OverlayLoaderContext = createContext({
    isOverlayLoading: false,
    message: "Loading...",
    subMessage: "",
    showOverlay: () => {},
    hideOverlay: () => {},
    withOverlayLoader: async (fn) => fn(),
});

export default OverlayLoaderContext;
