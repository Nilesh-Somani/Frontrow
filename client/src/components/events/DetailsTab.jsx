import { DndContext, closestCenter } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy } from "@dnd-kit/sortable";
import SortableGalleryItem from "./SortableGalleryItem";
import UploadBox from "./UploadBox";
import { ImageIcon } from "../Icon";
import Dropdown from "../Dropdown";
import { DatePicker, TimePicker, Input, Checkbox, Toggle } from "../../ui";
import { COMPREHENSIVE_TIMEZONES } from "../../utils/preferenceDatasets";

const DetailsTab = ({
    errors, clearError, registerField,
    date, setDate,
    startTime, setStartTime,
    duration, setDuration,
    timezone = "Asia/Kolkata", setTimezone,
    capacity, setCapacity,
    schedule, setSchedule,
    venues,
    locationMode, setLocationMode,
    locationName, setLocationName,
    address, setAddress,
    city, setCity,
    stateRegion, setStateRegion,
    country, setCountry,
    parking, setParking,
    entryNotes, setEntryNotes,
    saveVenue, setSaveVenue,
    selectedVenueId, setSelectedVenueId,
    onlinePlatform, setOnlinePlatform,
    onlineJoinUrl, setOnlineJoinUrl,
    onlineAccessNotes, setOnlineAccessNotes,
    policies, setPolicies,
    eventType, setEventType,
    allowWaitList, setAllowWaitList,
    galleryItems, setGalleryItems,
    handleGalleryImages,
    removeGalleryImageById,
    galleryInputRef,
    today, nowMinutes, minEventDate,
    isScheduleTimeValid
}) => {
    const canEditSchedule = Boolean(date && startTime && duration);


    return (
        <div className="space-y-6">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6">Event Details</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6" ref={registerField("date")}>
                <div>
                    <DatePicker
                        label="Date"
                        required={true}
                        value={date}
                        min={minEventDate}
                        size="lg"
                        placeholder="Select event date"
                        showPresets={true}
                        labelClassName="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
                        error={
                            typeof errors.date === "string"
                                ? errors.date
                                : errors.date
                                ? "Event date is required"
                                : ""
                        }
                        onChange={(val) => {
                            setDate(val);
                            clearError("date");
                            setStartTime("");
                            setSchedule([]);
                        }}
                    />
                </div>
                <div ref={registerField("startTime")}>
                    <TimePicker
                        label="Start Time"
                        required={true}
                        size="lg"
                        labelClassName="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
                        value={startTime}
                        min={
                            date === today
                                ? (() => {
                                      const d = new Date();
                                      return `${String(d.getHours()).padStart(2, "0")}:${String(
                                          d.getMinutes()
                                      ).padStart(2, "0")}`;
                                  })()
                                : undefined
                        }
                        error={errors.startTime ? "Start time is required" : ""}
                        onChange={(value) => {
                            if (date === today && value) {
                                const [h, m] = value.split(":").map(Number);
                                if (h * 60 + m < nowMinutes) return;
                            }
                            setStartTime(value);
                            setSchedule([]);
                            clearError("startTime");
                        }}
                    />
                </div>
                <div>
                    <Input
                        label="Duration (hours)"
                        labelClassName="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
                        placeholder="1"
                        type="number"
                        size="lg"
                        value={duration}
                        min={1}
                        onChange={(val) => setDuration(val)}
                    />
                </div>
                <div>
                    <Input
                        label="Capacity"
                        labelClassName="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
                        placeholder="100"
                        type="number"
                        size="lg"
                        value={capacity}
                        min={1}
                        onChange={(val) => setCapacity(val)}
                    />
                </div>
                <div className="md:col-span-2">
                    <label htmlFor="event-timezone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Event Timezone *</label>
                    <Dropdown
                        id="event-timezone"
                        value={timezone || "Asia/Kolkata"}
                        onChange={(tz) => setTimezone?.(tz)}
                        options={COMPREHENSIVE_TIMEZONES}
                        width="w-full"
                        searchable={true}
                        searchPlaceholder="Search event timezone..."
                        variant="form"
                    />
                    <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                        The canonical schedule timezone in which this event takes place. Attendees in other timezones will automatically see converted local times.
                    </p>
                </div>
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Event Schedule</label>
                {!canEditSchedule && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                        Please select <span className="font-medium text-gray-700 dark:text-gray-300">date, start time, and duration</span> to add schedule items.
                    </p>
                )}

                {schedule.map((item, i) => (
                    <div key={i} className="flex items-start gap-3 mb-2">
                        <div className="w-40 sm:w-44 shrink-0">
                            <TimePicker
                                disabled={!canEditSchedule}
                                value={item.time}
                                isTimeValid={isScheduleTimeValid}
                                error={
                                    item.time && !isScheduleTimeValid(item.time)
                                        ? "Outside event window"
                                        : ""
                                }
                                onChange={(value) => {
                                    if (value && !isScheduleTimeValid(value)) return;
                                    const s = [...schedule];
                                    s[i].time = value;
                                    setSchedule(s);
                                }}
                            />
                        </div>
                        <div className="flex-1 min-w-0">
                            <Input
                                placeholder="Opening Ceremony"
                                value={item.title}
                                disabled={!canEditSchedule}
                                onChange={(val) => {
                                    const s = [...schedule];
                                    s[i].title = val;
                                    setSchedule(s);
                                }}
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() =>
                                setSchedule((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 text-sm font-medium cursor-pointer pt-2.5"
                        >
                            Remove
                        </button>
                    </div>
                ))}

                <button
                    type="button"
                    disabled={!canEditSchedule}
                    onClick={() => setSchedule(prev => [...prev, { time: "", title: "" }])}
                    className="text-purple-600 dark:text-purple-400 text-sm font-medium cursor-pointer"
                >
                    + Add Schedule Item
                </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Event Location Mode *
                </label>

                <div className="flex flex-wrap bg-gray-100 dark:bg-gray-750 rounded-lg p-1 self-start sm:self-auto">
                    {["physical", "online", "hybrid"].map(mode => (
                        <button
                            key={mode}
                            type="button"
                            onClick={() => setLocationMode(mode)}
                            className={`px-4 py-1.5 text-sm font-medium rounded-md transition cursor-pointer
                    ${locationMode === mode
                                    ? "bg-purple-600 text-white"
                                    : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100"
                                }`}
                        >
                            {mode.charAt(0).toUpperCase() + mode.slice(1)}
                        </button>
                    ))}
                </div>
            </div>

            {locationMode !== "online" && venues?.length > 0 && (
                <div>
                    <Dropdown
                        label="Use Saved Venue"
                        value={selectedVenueId || ""}
                        placeholder="Select saved venue"
                        options={[
                            { label: "Select saved venue", value: "" },
                            ...venues.map((v) => ({
                                label: `${v.name} – ${v.city}`,
                                value: v._id,
                            })),
                        ]}
                        onChange={(value) => {
                            // Reset to defaults when "Select saved venue"
                            if (!value) {
                                setSelectedVenueId("");
                                setLocationName("");
                                setAddress("");
                                setCity("");
                                setStateRegion("");
                                setCountry("");
                                setParking("");
                                setEntryNotes("");
                                return;
                            }

                            const venue = venues.find((v) => v._id === value);
                            if (!venue) return;

                            setSelectedVenueId(venue._id);
                            setLocationName(venue.name || "");
                            setAddress(venue.address || "");
                            setCity(venue.city || "");
                            setStateRegion(venue.state || "");
                            setCountry(venue.country || "");
                            setParking(venue.parking || "");
                            setEntryNotes(venue.entryNotes || "");
                        }}
                        variant="form"
                        searchable={venues.length > 5}
                    />
                </div>
            )}

            {locationMode !== "online" && (
                <>
                    <div ref={registerField("locationName")}>
                        <Input
                            label="Location Name *"
                            size="lg"
                            placeholder="Convention Center"
                            value={locationName}
                            error={errors.locationName ? "Location name is required" : ""}
                            onChange={(val) => {
                                setLocationName(val);
                                clearError("locationName");
                            }}
                        />
                    </div>

                    <div ref={registerField("address")}>
                        <Input
                            label="Address *"
                            size="lg"
                            placeholder="123 Main Street"
                            value={address}
                            error={errors.address ? "Address is required" : ""}
                            onChange={(val) => {
                                setAddress(val);
                                clearError("address");
                            }}
                        />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Input
                            label="City"
                            size="lg"
                            value={city}
                            onChange={(val) => setCity(val)}
                            placeholder="Mumbai"
                        />

                        <Input
                            label="State"
                            size="lg"
                            value={stateRegion}
                            onChange={(val) => setStateRegion(val)}
                            placeholder="Maharashtra"
                        />

                        <Input
                            label="Country"
                            size="lg"
                            value={country}
                            onChange={(val) => setCountry(val)}
                            placeholder="India"
                        />
                    </div>

                    <Input
                        label="Parking Information"
                        size="lg"
                        value={parking}
                        placeholder="Parking available in basement / Street parking nearby / No parking available"
                        onChange={(val) => setParking(val)}
                    />

                    <Input
                        label="Entry Notes"
                        size="lg"
                        value={entryNotes}
                        placeholder="Bring valid ID, arrive 30 mins early"
                        onChange={(val) => setEntryNotes(val)}
                    />

                    <div className="mt-4">
                        <Checkbox
                            label="Save this venue for future events"
                            checked={saveVenue}
                            onChange={(checked) => setSaveVenue(checked)}
                        />
                    </div>
                </>
            )}

            {locationMode !== "physical" && (
                <>
                    <Input
                        label="Online Platform *"
                        size="lg"
                        placeholder="Zoom, Google Meet, Custom"
                        value={onlinePlatform}
                        error={errors.onlinePlatform ? "Online platform is required" : ""}
                        onChange={(val) => {
                            setOnlinePlatform(val);
                            clearError("onlinePlatform");
                        }}
                    />

                    <Input
                        label="Join URL *"
                        size="lg"
                        placeholder="https://zoom.us/..."
                        value={onlineJoinUrl}
                        error={errors.onlineJoinUrl ? "Join URL is required" : ""}
                        onChange={(val) => {
                            setOnlineJoinUrl(val);
                            clearError("onlineJoinUrl");
                        }}
                    />

                    <Input
                        label="Access Notes"
                        size="lg"
                        placeholder="Meeting password: 123456"
                        value={onlineAccessNotes}
                        onChange={(val) => setOnlineAccessNotes(val)}
                    />
                </>
            )}

            <div>
                <h3 className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-4">
                    Event Policies
                </h3>

                <div className="space-y-3">
                    <Input
                        label="Refund Policy"
                        labelClassName="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1"
                        value={policies.refund}
                        placeholder="Full refund up to 24 hours before event"
                        onChange={(val) => setPolicies((p) => ({ ...p, refund: val }))}
                    />

                    <Input
                        label="Age Limit"
                        labelClassName="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1"
                        value={policies.ageLimit}
                        placeholder="18+ only / All ages allowed"
                        onChange={(val) => setPolicies((p) => ({ ...p, ageLimit: val }))}
                    />

                    <Input
                        label="Entry Rules"
                        labelClassName="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1"
                        value={policies.entry}
                        placeholder="No re-entry, no outside food"
                        onChange={(val) => setPolicies((p) => ({ ...p, entry: val }))}
                    />
                </div>
            </div>

            <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        Event Type
                    </label>

                    <div className="flex flex-wrap bg-gray-100 dark:bg-gray-750 rounded-lg p-1 w-full sm:w-48">
                        {["public", "private"].map(type => (
                            <button
                                key={type}
                                type="button"
                                onClick={() => setEventType(type)}
                                className={`flex-1 py-1.5 text-sm font-medium rounded-md transition cursor-pointer ${eventType === type
                                    ? "bg-purple-600 text-white"
                                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                                    }`}
                            >
                                {type === "public" ? "Public" : "Private"}
                            </button>
                        ))}
                    </div>
                </div>
                <Toggle
                    label="Allow waitlist when sold out"
                    checked={Boolean(allowWaitList)}
                    onChange={setAllowWaitList}
                />
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Optional Gallery Image(s)
                </label>

                <div className="border-2 border-dashed border-gray-300 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 rounded-lg p-6 text-center">
                    <ImageIcon className="mx-auto text-gray-400 dark:text-gray-500 mb-2" />
                    <p className="text-gray-600 dark:text-gray-300 mb-2">
                        Upload optional images (multiple allowed)
                    </p>

                    <input
                        ref={galleryInputRef}
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleGalleryImages(e.target.files)}
                    />

                    <button
                        type="button"
                        onClick={() => galleryInputRef.current.click()}
                        className="rounded-lg border-2 border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 px-4 py-2 text-sm hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 dark:hover:text-white cursor-pointer transition"
                    >
                        Choose Images
                    </button>
                </div>

                {galleryItems.length > 0 && (
                    <DndContext
                        collisionDetection={closestCenter}
                        onDragEnd={(event) => {
                            const { active, over } = event;
                            if (!over || active.id === over.id) return;

                            setGalleryItems(items => {
                                const oldIndex = items.findIndex(i => i.id === active.id);
                                const newIndex = items.findIndex(i => i.id === over.id);
                                return arrayMove(items, oldIndex, newIndex);
                            });
                        }}
                    >
                        <SortableContext
                            items={galleryItems.map(i => i.id)}
                            strategy={rectSortingStrategy}
                        >
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-4">
                                {galleryItems.map(item => (
                                    <SortableGalleryItem
                                        key={item.id}
                                        item={item}
                                        onRemove={removeGalleryImageById}
                                    />
                                ))}
                            </div>
                        </SortableContext>
                    </DndContext>
                )}
            </div>
        </div>
    );
};

export default DetailsTab;