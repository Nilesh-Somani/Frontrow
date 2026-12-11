import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { Outlet, useLocation } from "react-router-dom";
import GuestPreferenceModal from "../components/GuestPreferenceModal";
import { useSessionHeartbeat } from "../hooks/useSessionHeartbeat";
import { fetchExchangeRates } from "../utils/currency";
import { getRouteDefaultTitle } from "../utils/routeTitles";
import { formatPageTitle } from "../hooks/usePageTitle";
import { clearBookmarkToast } from "../store/user/userSlice";
import { Toast } from "../ui";

import ErrorBoundary from "../components/ErrorBoundary";

export default function MainLayout() {
    const { pathname } = useLocation();
    const dispatch = useDispatch();
    const bookmarkToast = useSelector((state) => state.user?.bookmarkToast);
    useSessionHeartbeat();

    useEffect(() => {
        const defaultTitle = getRouteDefaultTitle(pathname);
        document.title = formatPageTitle(defaultTitle);
    }, [pathname]);

    useEffect(() => {
        fetchExchangeRates();
    }, []);

    return (
        <div className="min-h-screen min-h-[100dvh] flex flex-col bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 w-full max-w-full">
            <Navbar />

            <div className="flex-1 pt-15 flex flex-col w-full max-w-full min-w-0">
                <ErrorBoundary>
                    <Outlet />
                </ErrorBoundary>
            </div>

            <Footer />
            <GuestPreferenceModal />
            <Toast
                key={bookmarkToast?.id}
                message={bookmarkToast?.message}
                type={bookmarkToast?.type || "success"}
                onClose={() => dispatch(clearBookmarkToast())}
            />
        </div>
    );
}
