import { useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { BrandIcon, FacebookIcon, TwitterIcon, InstagramIcon, LinkedinIcon } from "./Icon";
import Dropdown from "./Dropdown";
import Tooltip from "../ui/Tooltip";

import {
    QUICK_LINKS_CONFIG,
    isLinkVisible,
    isConfiguredSocialUrl,
} from "../utils/footerNavigation.js";

function FooterLinkRow({ title, links }) {
    if (!links || links.length === 0) return null;

    return (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs leading-relaxed">
            <span className="font-bold text-teal-100 dark:text-gray-200 tracking-wide shrink-0 mr-0.5">
                {title}:
            </span>
            {links.map((item, idx) => {
                const isExternal = item.value.startsWith("http") || item.value.startsWith("mailto:");
                return (
                    <span key={`${item.value}-${item.label}`} className="inline-flex items-center gap-2">
                        {isExternal ? (
                            <a
                                href={item.value}
                                target={item.value.startsWith("http") ? "_blank" : undefined}
                                rel={item.value.startsWith("http") ? "noopener noreferrer" : undefined}
                                className="text-teal-50/90 dark:text-gray-300 hover:text-white dark:hover:text-white hover:underline transition-colors whitespace-nowrap"
                            >
                                {item.label}
                            </a>
                        ) : (
                            <Link
                                to={item.value}
                                className="text-teal-50/90 dark:text-gray-300 hover:text-white dark:hover:text-white hover:underline transition-colors whitespace-nowrap"
                            >
                                {item.label}
                            </Link>
                        )}
                        {idx < links.length - 1 && (
                            <span className="text-teal-500/70 dark:text-gray-600 select-none" aria-hidden="true">
                                |
                            </span>
                        )}
                    </span>
                );
            })}
        </div>
    );
}

export default function Footer() {
    const location = useLocation();
    const navigate = useNavigate();
    const authUser = useSelector((state) => state.auth?.user);
    const authLoading = useSelector((state) => state.auth?.loading);

    // Default to safe guest mode while loading unauthenticated state
    const currentRole = authLoading && !authUser ? "guest" : authUser?.role || "guest";

    // Derive role- & permission-aware Quick Links dynamically
    const quickLinks = useMemo(() => {
        return QUICK_LINKS_CONFIG.filter((link) => isLinkVisible(link, authUser, currentRole)).map((link) => ({
            label: link.label,
            value: link.value,
        }));
    }, [authUser, currentRole]);

    // Project & About links (universal public documentation)
    const projectLinks = useMemo(
        () => [
            { label: "About Project", value: "/about-project" },
            { label: "Features", value: "/features" },
            { label: "Architecture", value: "/architecture" },
            { label: "GitHub Repo", value: "https://github.com/Nilesh-Somani/Online-Event-Booking-and-Management" },
        ],
        []
    );

    // Genuine Support links (help & assistance destinations)
    const supportLinks = useMemo(
        () => [
            { label: "FAQ", value: "/about-project/section/faq" },
            { label: "Contact Support", value: "mailto:support@frontrow.events" },
        ],
        []
    );

    // Legal links
    const legalLinks = useMemo(
        () => [
            { label: "Privacy Policy", value: "/privacy" },
            { label: "Terms of Service", value: "/terms" },
            { label: "Refund Policy", value: "/refund" },
        ],
        []
    );

    const socialLinks = useMemo(() => {
        const raw = [
            { name: "Facebook", href: import.meta.env?.VITE_SOCIAL_FACEBOOK || "", icon: FacebookIcon },
            { name: "Twitter", href: import.meta.env?.VITE_SOCIAL_TWITTER || "", icon: TwitterIcon },
            { name: "Instagram", href: import.meta.env?.VITE_SOCIAL_INSTAGRAM || "", icon: InstagramIcon },
            { name: "LinkedIn", href: import.meta.env?.VITE_SOCIAL_LINKEDIN || "", icon: LinkedinIcon },
        ];
        return raw.filter((s) => isConfiguredSocialUrl(s.href));
    }, []);

    const handleDropdownNavigate = (target) => {
        if (!target) return;
        if (target.startsWith("http")) {
            window.open(target, "_blank", "noopener,noreferrer");
        } else if (target.startsWith("mailto:")) {
            window.location.href = target;
        } else {
            navigate(target);
        }
    };

    const getMatchingValue = (links) =>
        links.some((item) => item.value === location.pathname) ? location.pathname : "";

    return (
        <footer className="bg-teal-800 dark:bg-gray-950 text-white border-t border-teal-700/80 dark:border-gray-800 select-none">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5 md:gap-8">
                    {/* Left: Brand + Tagline + Configured Social Icons */}
                    <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-start justify-between gap-3 shrink-0 md:max-w-xs">
                        <div>
                            <Link to="/" className="inline-flex items-center gap-2.5 group">
                                <div className="w-8 h-8 bg-white dark:bg-gray-800 rounded-lg flex items-center justify-center shrink-0 shadow-xs border border-teal-600/20 dark:border-gray-700">
                                    <BrandIcon className="text-teal-800 dark:text-teal-400" size={18} />
                                </div>
                                <span className="font-bold text-lg tracking-tight text-white">Frontrow</span>
                            </Link>
                            <p className="text-teal-100/85 dark:text-gray-400 text-xs mt-1.5 leading-relaxed">
                                Your pass to the rooms where culture happens.
                            </p>
                        </div>

                        {socialLinks.length > 0 && (
                            <div className="flex items-center gap-2">
                                {socialLinks.map((s) => {
                                    const Icon = s.icon;
                                    return (
                                        <Tooltip key={s.name} content={s.name} variant="footer" placement="top">
                                            <a
                                                href={s.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                aria-label={s.name}
                                                className="w-7 h-7 rounded-md bg-teal-900/60 dark:bg-gray-900 hover:bg-teal-700 dark:hover:bg-gray-800 border border-teal-700/50 dark:border-gray-800 flex items-center justify-center text-teal-200 dark:text-gray-400 hover:text-white dark:hover:text-white transition-colors"
                                            >
                                                <Icon size={14} />
                                            </a>
                                        </Tooltip>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Right Mobile (md:hidden): 2-column Dropdown grid */}
                    <nav aria-label="Footer Mobile Navigation" className="grid grid-cols-2 gap-2.5 md:hidden w-full">
                        <Dropdown
                            value={getMatchingValue(quickLinks)}
                            options={quickLinks}
                            onChange={handleDropdownNavigate}
                            placeholder="Quick Links"
                            variant="footer"
                            direction="top"
                            width="w-full"
                        />
                        <Dropdown
                            value={getMatchingValue(projectLinks)}
                            options={projectLinks}
                            onChange={handleDropdownNavigate}
                            placeholder="Project & About"
                            variant="footer"
                            direction="top"
                            width="w-full"
                        />
                        <Dropdown
                            value={getMatchingValue(supportLinks)}
                            options={supportLinks}
                            onChange={handleDropdownNavigate}
                            placeholder="Support"
                            variant="footer"
                            direction="top"
                            width="w-full"
                        />
                        <Dropdown
                            value={getMatchingValue(legalLinks)}
                            options={legalLinks}
                            onChange={handleDropdownNavigate}
                            placeholder="Legal"
                            variant="footer"
                            direction="top"
                            width="w-full"
                        />
                    </nav>

                    {/* Right Desktop (hidden md:flex): Compact structured row-based link groups */}
                    <nav aria-label="Footer Navigation" className="hidden md:flex flex-col flex-1 min-w-0 gap-2">
                        <div className="rounded-lg bg-teal-900/35 dark:bg-gray-900/60 border border-teal-700/50 dark:border-gray-800/80 px-3.5 py-2">
                            <FooterLinkRow title="Quick Links" links={quickLinks} />
                        </div>
                        <div className="rounded-lg bg-teal-900/35 dark:bg-gray-900/60 border border-teal-700/50 dark:border-gray-800/80 px-3.5 py-2">
                            <FooterLinkRow title="Project & About" links={projectLinks} />
                        </div>
                        <div className="rounded-lg bg-teal-900/35 dark:bg-gray-900/60 border border-teal-700/50 dark:border-gray-800/80 px-3.5 py-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1.5">
                            <FooterLinkRow title="Support" links={supportLinks} />
                            <FooterLinkRow title="Legal" links={legalLinks} />
                        </div>
                    </nav>
                </div>

                {/* Bottom Bar: Compact single row */}
                <div className="border-t border-teal-700/60 dark:border-gray-800 mt-4 pt-3 flex flex-col sm:flex-row justify-between items-center gap-1.5 text-xs text-teal-200 dark:text-gray-400">
                    <p>© {new Date().getFullYear()} Frontrow. All rights reserved.</p>
                    <div className="flex items-center gap-1">
                        <span>Crafted with passion by</span>
                        <a
                            href="https://nileshsomani.in"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-white hover:underline transition-colors"
                        >
                            Nilesh Somani
                        </a>
                    </div>
                </div>
            </div>
        </footer>
    );
}
