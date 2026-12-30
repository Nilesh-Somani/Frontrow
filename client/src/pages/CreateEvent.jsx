import { useState, useRef, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { fetchCategories } from "../store/category/categorySlice";
import { createEvent } from "../store/events/eventsSlice";
import { fetchEventDraft, saveEventDraft, clearEventDraft, } from "../store/events/eventDraftSlice";
import { uploadImage as uploadImageThunk, deleteImage } from "../store/upload/uploadSlice";
import { createVenue, fetchMyVenues } from "../store/venue/venueSlice";
import { InfoIcon, FileIcon, BookingsIcon, SuccessIcon, AddIcon, DeleteIcon, ImageIcon, ArrowLeftIcon, ArrowRightIcon, } from "../components/Icon";
import BasicInfoTab from "../components/events/BasicInfoTab";
import DetailsTab from "../components/events/DetailsTab";
import TicketsTab from "../components/events/TicketsTab";
import ReviewTab from "../components/events/ReviewTab";
import { Modal } from "../ui";
import { usePreferences } from "../hooks/usePreferences";
import { usePageTitle } from "../hooks/usePageTitle";
import { getScrollBehavior } from "../utils/scroll";
import axios from "../api/axios";

export default function CreateEvent() {
    usePageTitle("Create Event");
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { timezone: organizerTimezone, currency: organizerCurrency } = usePreferences();
    const { categories: allCategories } = useSelector((state) => state.categories);
    const { venues } = useSelector((state) => state.venues);

    const [eventTimezone, setEventTimezone] = useState(organizerTimezone || "Asia/Kolkata");
    const [eventCurrency, setEventCurrency] = useState(organizerCurrency || "INR");
    const [currencyRateMode, setCurrencyRateMode] = useState("live");
    const [payoutConfig, setPayoutConfig] = useState({
        useDefaultMethod: true,
        primaryMethod: "bank",
        payoutSchedule: "after_event",
        duringEventAdvancePercent: 50,
        bank: { accountHolder: "", accountNumber: "", ifsc: "", bankName: "" },
        upi: { vpa: "", accountHolder: "" },
    });

    useEffect(() => {
        dispatch(fetchCategories());
        dispatch(fetchEventDraft());
        dispatch(fetchMyVenues());
        axios
            .get("/users/organizer/payout")
            .then((res) => {
                const p = res.data?.data?.payout;
                if (p) {
                    setPayoutConfig((prev) => ({
                        ...prev,
                        primaryMethod: p.primaryMethod || prev.primaryMethod,
                        payoutSchedule: p.payoutSchedule || prev.payoutSchedule,
                        duringEventAdvancePercent: p.duringEventAdvancePercent || prev.duringEventAdvancePercent,
                        bank: { ...prev.bank, ...(p.bank || {}) },
                        upi: { ...prev.upi, ...(p.upi || {}) },
                    }));
                }
            })
            .catch(() => {});
    }, [dispatch]);

    const [currentTab, setCurrentTab] = useState(0);
    const [tickets, setTickets] = useState([
        { name: "General Admission", price: "", quantity: "" },
    ]);

    // -------- BASIC INFO STATE --------
    const [title, setTitle] = useState("");
    const [selectedCategoryIds, setSelectedCategoryIds] = useState([]);
    const [tags, setTags] = useState([]);
    const [description, setDescription] = useState("");
    const [highlights, setHighlights] = useState([]);
    const [highlightInput, setHighlightInput] = useState("");

    // -------- IMAGES --------
    const [cardImage, setCardImage] = useState(null);
    const [cardPreview, setCardPreview] = useState(cardImage);

    const [coverImage, setCoverImage] = useState(null);
    const [coverPreview, setCoverPreview] = useState(coverImage);

    const [galleryItems, setGalleryItems] = useState([]);

    const [cardUploading, setCardUploading] = useState(false);
    const [coverUploading, setCoverUploading] = useState(false);

    // -------- DETAILS STATE --------
    const [date, setDate] = useState("");
    const [startTime, setStartTime] = useState("");
    const [schedule, setSchedule] = useState([]);
    const [duration, setDuration] = useState("");
    const [capacity, setCapacity] = useState("");
    // -------- LOCATION MODE STATE --------
    const [locationMode, setLocationMode] = useState("physical"); // physical | online | hybrid

    // Physical location (existing)
    const [locationName, setLocationName] = useState("");
    const [address, setAddress] = useState("");
    const [city, setCity] = useState("");
    const [stateRegion, setStateRegion] = useState("");
    const [country, setCountry] = useState("");
    const [coordinates, setCoordinates] = useState(null); // { lat: Number, lng: Number }
    const [parking, setParking] = useState("");
    const [entryNotes, setEntryNotes] = useState("");

    const [saveVenue, setSaveVenue] = useState(false);
    const [selectedVenueId, setSelectedVenueId] = useState(null);

    // Online location (new)
    const [onlinePlatform, setOnlinePlatform] = useState("");
    const [onlineJoinUrl, setOnlineJoinUrl] = useState("");
    const [onlineAccessNotes, setOnlineAccessNotes] = useState("");

    const [policies, setPolicies] = useState({
        refund: "",
        ageLimit: "",
        entry: "",
    });
    const [eventType, setEventType] = useState("public"); // "public" | "private"
    const [allowWaitList, setAllowWaitList] = useState(false);

    const clearError = (key) => {
        setErrors(prev => {
            if (!prev[key]) return prev;
            const copy = { ...prev };
            delete copy[key];
            return copy;
        });
    };

    const [submitStatus, setSubmitStatus] = useState(null); // null | "success" | "error"
    const [submitMessage, setSubmitMessage] = useState("");

    const cardInputRef = useRef(null);
    const coverInputRef = useRef(null);
    const galleryInputRef = useRef(null);
    const uploadControllersRef = useRef({});
    const hasHydratedRef = useRef(false);
    const lastSavedRef = useRef(null);
    const hasInitializedDraftRef = useRef(false);

    const [errors, setErrors] = useState({});
    const fieldRefs = useRef({});

    const registerField = (name) => (el) => {
        if (!el) return;
        fieldRefs.current[name] = el;
    };

    const availableTags = useMemo(() => {
        const raw = allCategories
            .filter((cat) => selectedCategoryIds.includes(cat._id || cat.slug || cat.name))
            .flatMap((cat) => cat.tags || []);
        return Array.from(new Set(raw));
    }, [allCategories, selectedCategoryIds]);

    const activeTags = useMemo(
        () => tags.filter((tag) => availableTags.includes(tag)),
        [tags, availableTags]
    );

    useEffect(() => {
        let active = true;
        dispatch(fetchCategories());
        dispatch(fetchMyVenues());
        axios
            .get("/users/organizer/payout")
            .then((res) => {
                if (!active) return;
                const p = res.data?.data?.payout;
                if (p) {
                    setPayoutConfig((prev) => ({
                        ...prev,
                        primaryMethod: p.primaryMethod || prev.primaryMethod,
                        payoutSchedule: p.payoutSchedule || prev.payoutSchedule,
                        duringEventAdvancePercent: p.duringEventAdvancePercent || prev.duringEventAdvancePercent,
                        bank: { ...prev.bank, ...(p.bank || {}) },
                        upi: { ...prev.upi, ...(p.upi || {}) },
                    }));
                }
            })
            .catch(() => {});

        dispatch(fetchEventDraft())
            .unwrap()
            .then((fetchedDraft) => {
                if (!active) return;
                if (!fetchedDraft) {
                    if (!hasInitializedDraftRef.current) {
                        hasInitializedDraftRef.current = true;
                        hasHydratedRef.current = true;
                        const emptyDraft = {
                            lastStep: 0,
                            title: "",
                            description: "",
                            categories: [],
                            tags: [],
                            eventType: "public",
                            highlights: [],
                            schedule: [],
                            tickets: [],
                            images: {
                                card: null,
                                cover: null,
                                gallery: [],
                            },
                        };
                        lastSavedRef.current = JSON.stringify(emptyDraft);
                        dispatch(saveEventDraft(emptyDraft));
                    }
                    return;
                }

                if (hasHydratedRef.current) return;
                hasHydratedRef.current = true;

                setCurrentTab(fetchedDraft.lastStep ?? 0);
                setTitle(fetchedDraft.title ?? "");
                setSelectedCategoryIds(fetchedDraft.categories ?? []);
                setTags(fetchedDraft.tags ?? []);
                setDescription(fetchedDraft.description ?? "");
                setHighlights(fetchedDraft.highlights ?? []);

                setDate(fetchedDraft.date ? fetchedDraft.date.slice(0, 10) : "");
                setStartTime(fetchedDraft.startTime ?? "");
                setDuration(fetchedDraft.durationHours ?? "");
                setCapacity(fetchedDraft.capacity ?? "");
                if (fetchedDraft.timezone) setEventTimezone(fetchedDraft.timezone);
                if (fetchedDraft.originalCurrency || fetchedDraft.currency) {
                    setEventCurrency(fetchedDraft.originalCurrency || fetchedDraft.currency);
                }
                if (fetchedDraft.currencyRateMode) setCurrencyRateMode(fetchedDraft.currencyRateMode);
                if (fetchedDraft.payoutConfig) {
                    setPayoutConfig((prev) => ({ ...prev, ...fetchedDraft.payoutConfig }));
                }

                setLocationMode(fetchedDraft.location?.mode || "physical");
                const venue = fetchedDraft.location?.physical?.venueSnapshot;
                setLocationName(venue?.name ?? "");
                setAddress(venue?.address ?? "");
                setCity(venue?.city ?? "");
                setStateRegion(venue?.state ?? "");
                setCountry(venue?.country ?? "");
                setCoordinates(venue?.coordinates ?? null);
                setParking(venue?.parking ?? "");
                setEntryNotes(venue?.entryNotes ?? "");
                setOnlinePlatform(fetchedDraft.location?.online?.platform ?? "");
                setOnlineJoinUrl(fetchedDraft.location?.online?.joinUrl ?? "");
                setOnlineAccessNotes(fetchedDraft.location?.online?.accessNotes ?? "");

                setPolicies(fetchedDraft.policies ?? { refund: "", ageLimit: "", entry: "" });
                setEventType(fetchedDraft.eventType ?? "public");
                setAllowWaitList(fetchedDraft.allowWaitList ?? false);

                setTickets(
                    fetchedDraft.tickets && fetchedDraft.tickets.length > 0
                        ? fetchedDraft.tickets
                        : [{ name: "", price: "", quantity: "" }]
                );
                setSchedule(fetchedDraft.schedule ?? []);

                if (fetchedDraft.images?.card) {
                    setCardImage(fetchedDraft.images.card);
                    setCardPreview(fetchedDraft.images.card.url);
                }

                if (fetchedDraft.images?.cover) {
                    setCoverImage(fetchedDraft.images.cover);
                    setCoverPreview(fetchedDraft.images.cover.url);
                }

                setGalleryItems(fetchedDraft.images?.gallery ?? []);
                lastSavedRef.current = JSON.stringify(fetchedDraft);
            })
            .catch(() => {
                // fetchEventDraft failed; do NOT auto-save an empty draft
            });

        return () => {
            active = false;
        };
    }, [dispatch]);

    useEffect(() => {
        if (!hasHydratedRef.current) return;

        const payload = {
            lastStep: currentTab,
            title,
            description,
            categories: selectedCategoryIds,
            tags: activeTags,
            eventType,
            date,
            startTime,
            durationHours: duration ? Number(duration) : null,
            timezone: eventTimezone,
            currency: eventCurrency,
            originalCurrency: eventCurrency,
            currencyRateMode,
            payoutConfig,
            location: {
                mode: locationMode,
                physical: locationMode !== "online" ? {
                    venueSnapshot: {
                        name: locationName,
                        address,
                        city,
                        state: stateRegion,
                        country,
                        coordinates,
                        parking: parking || null,
                        entryNotes: entryNotes || null,
                    },
                } : undefined,
                online: locationMode !== "physical" ? {
                    platform: onlinePlatform || null,
                    joinUrl: onlineJoinUrl || null,
                    accessNotes: onlineAccessNotes || null,
                } : undefined,
            },
            images: {
                card: cardImage,
                cover: coverImage,
                gallery: galleryItems.filter(i => !i.uploading),
            },
            highlights,
            schedule,
            capacity: capacity ? Number(capacity) : null,
            allowWaitList,
            tickets,
        };

        const serialized = JSON.stringify(payload);

        if (serialized === lastSavedRef.current) return;

        const timeout = setTimeout(() => {
            dispatch(saveEventDraft(payload));
            lastSavedRef.current = serialized;
        }, 800);

        return () => clearTimeout(timeout);
    }, [dispatch, currentTab, title, description, selectedCategoryIds, activeTags, highlights, date, startTime, duration, capacity, locationMode, locationName, address, city, stateRegion, country, coordinates, parking, entryNotes, onlinePlatform, onlineJoinUrl, onlineAccessNotes, eventType, allowWaitList, tickets, schedule, cardImage, coverImage, galleryItems, eventCurrency, eventTimezone, currencyRateMode, payoutConfig]);

    const nextTab = () => {
        const e = validateTab(currentTab);
        setErrors(e);

        if (Object.keys(e).length > 0) {
            const firstKey = Object.keys(e)[0];
            fieldRefs.current[firstKey]?.scrollIntoView({
                behavior: getScrollBehavior("smooth"),
                block: "center",
            });
            return;
        }

        setCurrentTab(t => t + 1);
    };

    const prevTab = () => {
        if (currentTab > 0) setCurrentTab(currentTab - 1);
    };

    const addTicket = () => {
        setTickets([...tickets, { name: "", price: "", quantity: "" }]);
    };

    const handleSingleImage = async (file, setImage, setPreview, setLoading, errorKey) => {
        if (!file) return;
        setLoading(true);

        try {
            const result = await dispatch(
                uploadImageThunk({ file, folder: "events" })
            ).unwrap();

            setImage(result);        // { url, publicId }
            setPreview(result.url);  // Cloudinary URL
            clearError(errorKey)
        } catch (err) {
            console.error(err);
            setErrors((prev) => ({ ...prev, [errorKey]: "Image upload failed" }));
        } finally {
            setLoading(false);
        }
    };

    const handleGalleryImages = async (files) => {
        if (!files?.length) return;

        const fileArray = Array.from(files);

        fileArray.forEach(async (file) => {
            const tempId = crypto.randomUUID();

            // 1️⃣ Add placeholder immediately
            setGalleryItems(prev => [
                ...prev,
                { id: tempId, url: null, publicId: null, uploading: true }
            ]);

            try {
                const controller = new AbortController();
                uploadControllersRef.current[tempId] = controller;

                const result = await dispatch(
                    uploadImageThunk({
                        file,
                        folder: "events",
                        signal: controller.signal
                    })
                ).unwrap();

                delete uploadControllersRef.current[tempId];

                // 2️⃣ Replace placeholder with real image
                setGalleryItems(prev =>
                    prev.map(item =>
                        item.id === tempId
                            ? {
                                ...item,
                                url: result.url,
                                publicId: result.publicId,
                                uploading: false
                            }
                            : item
                    )
                );
            } catch (err) {
                console.error(err);
                delete uploadControllersRef.current[tempId];

                // 3️⃣ Remove failed placeholder
                setGalleryItems(prev =>
                    prev.filter(item => item.id !== tempId)
                );
            }
        });
    };

    const removeCardImage = async () => {
        if (cardImage?.publicId) {
            await dispatch(deleteImage(cardImage.publicId));
        }
        setCardImage(null);
        setCardPreview(null);
        if (cardInputRef.current) cardInputRef.current.value = "";
    };

    const removeCoverImage = async () => {
        if (coverImage?.publicId) {
            await dispatch(deleteImage(coverImage.publicId));
        }
        setCoverImage(null);
        setCoverPreview(null);
        if (coverInputRef.current) coverInputRef.current.value = "";
    };

    const removeGalleryImageById = async (id) => {
        setGalleryItems(prev => {
            const item = prev.find(i => i.id === id);
            if (!item) return prev;

            // 1. Cancel upload if still uploading
            if (item.uploading && uploadControllersRef.current[id]) {
                uploadControllersRef.current[id].abort();
                delete uploadControllersRef.current[id];
            }

            // 2. Delete from cloud (fire-and-forget)
            if (item.publicId) {
                dispatch(deleteImage(item.publicId));
            }

            // 3. Remove from UI
            return prev.filter(i => i.id !== id);
        });
    };

    const isUploading =
        cardUploading ||
        coverUploading ||
        galleryItems.some(i => i.uploading);

    const toMinutes = (time) => {
        if (!time) return null;
        const [h, m] = time.split(":").map(Number);
        return h * 60 + m;
    };

    const eventStartMinutes = toMinutes(startTime);
    const eventEndMinutes =
        eventStartMinutes !== null && duration
            ? eventStartMinutes + Number(duration) * 60
            : null;

    const today = new Date().toISOString().split("T")[0];
    const nowMinutes = (() => {
        const d = new Date();
        return d.getHours() * 60 + d.getMinutes();
    })();
    const minEventDate = (() => {
        const d = new Date();
        d.setDate(d.getDate() + 2);
        return d.toISOString().split("T")[0];
    })();


    const isScheduleTimeValid = (time) => {
        if (!time || !startTime || !date) return true;

        const t = toMinutes(time);

        // ⛔ Event start/end window
        if (eventStartMinutes !== null && t < eventStartMinutes) return false;
        if (eventEndMinutes !== null && t > eventEndMinutes) return false;

        // ⛔ If event is today, schedule must also be future
        if (date === today && t < nowMinutes) return false;

        return true;
    };

    const validateTickets = () => {
        const cap = Number(capacity || 0);

        let totalQty = 0;

        for (const t of tickets) {
            if (Number(t.price) < 0) return "Ticket price cannot be negative";
            if (Number(t.quantity) < 1) return "Ticket quantity must be at least 1";

            totalQty += Number(t.quantity);

            if (cap && Number(t.quantity) > cap)
                return "Ticket quantity cannot exceed event capacity";
        }

        if (cap && totalQty > cap)
            return "Total ticket quantity exceeds event capacity";

        return null;
    };

    const validateTab = (tab) => {
        const e = {};

        // -------- TAB 0: BASIC INFO --------
        if (tab === 0) {
            if (!title.trim()) e.title = true;
            if (selectedCategoryIds.length === 0) e.categories = true;
            if (!description.trim()) e.description = true;
            if (!cardImage) e.cardImage = true;
            if (!coverImage) e.coverImage = true;
        }

        // -------- TAB 1: DETAILS --------
        if (tab === 1) {
            if (!date) e.date = true;
            if (date && date < minEventDate) {
                e.date = "Events must be scheduled at least 2 days in advance";
            }
            if (!startTime) e.startTime = true;
            if (locationMode !== "online" && !locationName.trim()) e.locationName = true;
            if (locationMode !== "online" && !address.trim()) e.address = true;
            if (locationMode !== "physical" && !onlinePlatform.trim()) e.onlinePlatform = true;
            if (locationMode !== "physical" && !onlineJoinUrl.trim()) e.onlineJoinUrl = true;
        }

        // -------- TAB 2: TICKETS --------
        if (tab === 2) {
            if (tickets.length === 0) e.tickets = true;

            tickets.forEach((t, i) => {
                if (
                    !t.name?.trim() ||
                    t.price === "" ||
                    t.price === null ||
                    t.price === undefined ||
                    !t.quantity
                ) {
                    e[`ticket-${i}`] = true;
                }
            });

            const ticketError = validateTickets();
            if (ticketError) e.ticketValidation = ticketError;
        }

        return e;
    };

    const handleSubmit = async () => {
        if (isUploading) {
            setSubmitStatus("error");
            setSubmitMessage("Please wait until all images finish uploading.");
            return;
        }

        try {
            let venueId = selectedVenueId;
            
            const payload = {
                title,
                description,
                categories: selectedCategoryIds,
                tags: activeTags,
                eventType,

                date,
                startTime,
                durationHours: duration ? Number(duration) : null,
                timezone: eventTimezone,
                currency: eventCurrency,
                originalCurrency: eventCurrency,
                currencyRateMode,
                payoutConfig,

                location: {
                    mode: locationMode,
                    physical: locationMode !== "online" ? {
                        venueId,
                        venueSnapshot: {
                            name: locationName,
                            address,
                            city,
                            state: stateRegion,
                            country,
                            coordinates,
                            parking: parking || null,
                            entryNotes: entryNotes || null,
                        },
                    } : undefined,
                    online: locationMode !== "physical" ? {
                        platform: onlinePlatform || null,
                        joinUrl: onlineJoinUrl || null,
                        accessNotes: onlineAccessNotes || null,
                    } : undefined,
                },

                images: {
                    card: cardImage
                        ? { url: cardImage.url, alt: "" }
                        : null,

                    cover: coverImage
                        ? { url: coverImage.url, alt: "" }
                        : null,

                    gallery: galleryItems
                        .filter(i => !i.uploading)
                        .map(i => ({
                            url: i.url,
                            alt: "",
                        })),
                },

                highlights,
                schedule,
                policies,

                capacity: capacity ? Number(capacity) : null,
                allowWaitList,

                tickets: tickets.map(t => ({
                    name: t.name.trim(),
                    price: Number(t.price),
                    quantity: Number(t.quantity),
                    currency: eventCurrency,
                    originalCurrency: eventCurrency,
                })),
            };

            if (saveVenue && locationMode !== "online" && !venueId) {
                const res = await dispatch(createVenue({
                    name: locationName,
                    address,
                    city,
                    state: stateRegion,
                    country,
                    coordinates,
                    parking,
                    entryNotes,
                })).unwrap();

                venueId = res.venue._id;
                setSelectedVenueId(venueId);
            }

            await dispatch(createEvent(payload)).unwrap();
            await dispatch(clearEventDraft());

            setSubmitStatus("success");
            setSubmitMessage("Your event has been submitted for approval.")
        } catch (err) {
            setSubmitStatus("error");
            setSubmitMessage(
                "Something went wrong while creating the event. Your progress is saved. Please try again in a few minutes."
            );
            console.log(err);
        }
    };

    useEffect(() => {
        if (submitStatus === "success") {
            const t = setTimeout(() => {
                navigate("/events");
            }, 5000);

            return () => clearTimeout(t);
        }
    }, [submitStatus, navigate]);

    return (
        <>
            <div>
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                    {/* Header */}
                    <div className="text-center mb-8">
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Create New Event</h1>
                        <p className="text-gray-600 dark:text-gray-400 mt-2">Fill in the details to create your event</p>
                    </div>

                    {/* Tab Progress */}
                    <div className="mb-8">
                        <div className="flex items-center justify-center">
                            {[
                                { label: "Basic Info", icon: <InfoIcon /> },
                                { label: "Details", icon: <FileIcon /> },
                                { label: "Tickets", icon: <BookingsIcon /> },
                                { label: "Review", icon: <SuccessIcon /> },
                            ].map((tab, idx) => (
                                <div key={tab.label} className="flex items-center">
                                    {/* ICON + LABEL */}
                                    <div className="flex flex-col items-center sm:flex-row sm:items-center px-2">
                                        <div
                                            className={`flex items-center justify-center w-10 h-10 rounded-full border-2 ${currentTab >= idx
                                                ? "bg-purple-600 border-purple-600 text-white"
                                                : "border-gray-300 dark:border-gray-600 text-gray-400 dark:text-gray-500"
                                                }`}
                                        >
                                            {tab.icon}
                                        </div>

                                        <span
                                            className={`mt-1 text-xs text-center sm:mt-0 sm:ml-2 sm:text-sm font-medium whitespace-nowrap ${currentTab >= idx ? "text-purple-600 dark:text-purple-400" : "text-gray-400 dark:text-gray-500"
                                                }`}
                                        >
                                            {tab.label}
                                        </span>
                                    </div>

                                    {/* CONNECTOR (always horizontal) */}
                                    {idx < 3 && (
                                        <div
                                            className={`h-0.5 w-3 mx-0 min-[350px]:w-4 min-[350px]:mx-1 min-[450px]:w-8 min-[450px]:mx-2 min-[800px]:w-16 min-[800px]:mx-4 ${currentTab > idx ? "bg-purple-600" : "bg-gray-300 dark:bg-gray-700"
                                                }`}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Tab Content */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-8 space-y-6">
                        {/* ---------------- BASIC INFO ---------------- */}
                        {currentTab === 0 && <BasicInfoTab
                            errors={errors}
                            clearError={clearError}
                            registerField={registerField}
                            title={title}
                            setTitle={setTitle}
                            selectedCategoryIds={selectedCategoryIds}
                            setSelectedCategoryIds={setSelectedCategoryIds}
                            tags={activeTags}
                            setTags={setTags}
                            description={description}
                            setDescription={setDescription}
                            highlights={highlights}
                            setHighlights={setHighlights}
                            highlightInput={highlightInput}
                            setHighlightInput={setHighlightInput}
                            setCardImage={setCardImage}
                            cardPreview={cardPreview}
                            setCardPreview={setCardPreview}
                            setCoverImage={setCoverImage}
                            coverPreview={coverPreview}
                            setCoverPreview={setCoverPreview}
                            cardUploading={cardUploading}
                            setCardUploading={setCardUploading}
                            coverUploading={coverUploading}
                            setCoverUploading={setCoverUploading}
                            allCategories={allCategories}
                            availableTags={availableTags}
                            handleSingleImage={handleSingleImage}
                            removeCardImage={removeCardImage}
                            removeCoverImage={removeCoverImage}
                            cardInputRef={cardInputRef}
                            coverInputRef={coverInputRef}
                            date={date}
                            locationName={locationName}
                        />}

                        {/* ---------------- DETAILS ---------------- */}
                        {currentTab === 1 && <DetailsTab
                            errors={errors}
                            clearError={clearError}
                            registerField={registerField}
                            date={date}
                            setDate={setDate}
                            startTime={startTime}
                            setStartTime={setStartTime}
                            duration={duration}
                            setDuration={setDuration}
                            capacity={capacity}
                            setCapacity={setCapacity}
                            schedule={schedule}
                            setSchedule={setSchedule}
                            venues={venues}
                            locationMode={locationMode}
                            setLocationMode={setLocationMode}
                            locationName={locationName}
                            setLocationName={setLocationName}
                            address={address}
                            setAddress={setAddress}
                            city={city}
                            setCity={setCity}
                            stateRegion={stateRegion}
                            setStateRegion={setStateRegion}
                            country={country}
                            setCountry={setCountry}
                            parking={parking}
                            setParking={setParking}
                            entryNotes={entryNotes}
                            setEntryNotes={setEntryNotes}
                            saveVenue={saveVenue}
                            setSaveVenue={setSaveVenue}
                            selectedVenueId={selectedVenueId}
                            setSelectedVenueId={setSelectedVenueId}
                            onlinePlatform={onlinePlatform}
                            setOnlinePlatform={setOnlinePlatform}
                            onlineJoinUrl={onlineJoinUrl}
                            setOnlineJoinUrl={setOnlineJoinUrl}
                            onlineAccessNotes={onlineAccessNotes}
                            setOnlineAccessNotes={setOnlineAccessNotes}
                            policies={policies}
                            setPolicies={setPolicies}
                            eventType={eventType}
                            setEventType={setEventType}
                            allowWaitList={allowWaitList}
                            setAllowWaitList={setAllowWaitList}
                            galleryItems={galleryItems}
                            setGalleryItems={setGalleryItems}
                            handleGalleryImages={handleGalleryImages}
                            removeGalleryImageById={removeGalleryImageById}
                            galleryInputRef={galleryInputRef}
                            today={today}
                            nowMinutes={nowMinutes}
                            minEventDate={minEventDate}
                            isScheduleTimeValid={isScheduleTimeValid}
                            timezone={eventTimezone}
                            setTimezone={setEventTimezone}
                        />}

                        {/* Tickets tab */}
                        {currentTab === 2 && <TicketsTab
                            errors={errors}
                            clearError={clearError}
                            registerField={registerField}
                            tickets={tickets}
                            setTickets={setTickets}
                            addTicket={addTicket}
                            currency={eventCurrency}
                            setCurrency={setEventCurrency}
                            currencyRateMode={currencyRateMode}
                            setCurrencyRateMode={setCurrencyRateMode}
                            payoutConfig={payoutConfig}
                            setPayoutConfig={setPayoutConfig}
                        />}

                        {/* Review tab */}
                        {currentTab === 3 && <ReviewTab
                            title={title}
                            selectedCategoryIds={selectedCategoryIds}
                            tags={activeTags}
                            description={description}
                            highlights={highlights}
                            date={date}
                            startTime={startTime}
                            duration={duration}
                            timezone={eventTimezone}
                            capacity={capacity}
                            schedule={schedule}
                            locationMode={locationMode}
                            locationName={locationName}
                            address={address}
                            city={city}
                            stateRegion={stateRegion}
                            country={country}
                            parking={parking}
                            entryNotes={entryNotes}
                            onlinePlatform={onlinePlatform}
                            onlineJoinUrl={onlineJoinUrl}
                            onlineAccessNotes={onlineAccessNotes}
                            policies={policies}
                            eventType={eventType}
                            allowWaitList={allowWaitList}
                            cardPreview={cardPreview}
                            coverPreview={coverPreview}
                            galleryItems={galleryItems}
                            allCategories={allCategories}
                            removeCardImage={removeCardImage}
                            removeCoverImage={removeCoverImage}
                            tickets={tickets}
                            currency={eventCurrency}
                            currencyRateMode={currencyRateMode}
                            payoutConfig={payoutConfig}
                        />}

                        {/* Navigation Buttons */}
                        <div className="flex justify-between mt-8 pt-6 border-t border-gray-200 dark:border-gray-700">
                            <button
                                type="button"
                                onClick={prevTab}
                                disabled={currentTab === 0}
                                className={`inline-flex items-center font-medium rounded-lg transition-all duration-200 whitespace-nowrap cursor-pointer border-2 border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 px-6 py-3 text-base ${currentTab === 0 ? "opacity-50 cursor-not-allowed" : "hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 dark:hover:text-white"
                                    }`}
                            >
                                <ArrowLeftIcon className="mr-2" />Previous
                            </button>
                            <button
                                type="button"
                                disabled={isUploading}
                                onClick={currentTab < 3 ? nextTab : handleSubmit}
                                className={`inline-flex items-center font-medium rounded-lg transition-all duration-200 px-6 py-3 text-base ${isUploading
                                    ? "bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed"
                                    : "cursor-pointer bg-linear-to-r from-purple-600 to-pink-600 text-white hover:from-purple-700 hover:to-pink-700 shadow-lg"
                                    }`}

                            >
                                {isUploading ? "Uploading..." : currentTab < 3 ? "Next" : "Finish"}
                                <ArrowRightIcon className="ml-2" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <Modal
                isOpen={Boolean(submitStatus)}
                onClose={() => {
                    if (submitStatus === "success") {
                        navigate("/events");
                    } else {
                        setSubmitStatus(null);
                    }
                }}
                title={submitStatus === "success" ? "Event Submitted" : "Submission Failed"}
                maxWidth="max-w-sm"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        {submitStatus === "success" ? (
                            <button
                                type="button"
                                onClick={() => navigate("/events")}
                                className="w-full bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-xl font-medium transition cursor-pointer text-center shadow-xs"
                            >
                                Go to Events
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setSubmitStatus(null)}
                                className="w-full border border-gray-300 dark:border-gray-600 px-4 py-2.5 rounded-xl font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-750 transition cursor-pointer text-center"
                            >
                                Close
                            </button>
                        )}
                    </div>
                }
            >
                <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed text-center">{submitMessage}</p>
            </Modal>
        </>
    );
}