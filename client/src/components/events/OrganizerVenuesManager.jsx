import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    fetchMyVenues,
    createVenue,
    updateVenue,
    deleteVenue,
} from "../../store/venue/venueSlice";
import { ConfirmDialog, Form, Input, Modal, Textarea } from "../../ui";
import { LocationIcon, EditIcon, DeleteIcon, AddIcon } from "../Icon";

const EMPTY_VENUE_FORM = {
    name: "",
    venueType: "",
    address: "",
    city: "",
    state: "",
    country: "",
    capacity: "",
    costPerDay: "",
    parking: "",
    entryNotes: "",
    description: "",
};

/**
 * Multi-Venue Manager for Organizers
 * Manages multiple reusable venues synced with /api/venues.
 */
export default function OrganizerVenuesManager() {
    const dispatch = useDispatch();
    const { venues = [], loading = false } = useSelector((state) => state.venues || {});

    const [modalOpen, setModalOpen] = useState(false);
    const [editingVenueId, setEditingVenueId] = useState(null);
    const [form, setForm] = useState(EMPTY_VENUE_FORM);
    const [savingVenue, setSavingVenue] = useState(false);
    const [venueToRemove, setVenueToRemove] = useState(null);
    const [removing, setRemoving] = useState(false);
    const [feedback, setFeedback] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        dispatch(fetchMyVenues());
    }, [dispatch]);

    const openCreateModal = () => {
        setEditingVenueId(null);
        setForm(EMPTY_VENUE_FORM);
        setError("");
        setModalOpen(true);
    };

    const openEditModal = (venue) => {
        setEditingVenueId(venue._id);
        setForm({
            name: venue.name || "",
            venueType: venue.venueType || "",
            address: venue.address || "",
            city: venue.city || "",
            state: venue.state || "",
            country: venue.country || "",
            capacity: venue.capacity ?? "",
            costPerDay: venue.costPerDay ?? "",
            parking: venue.parking || "",
            entryNotes: venue.entryNotes || "",
            description: venue.description || "",
        });
        setError("");
        setModalOpen(true);
    };

    const handleSubmit = async (e) => {
        e?.preventDefault();
        setError("");
        if (!form.name.trim() || !form.address.trim()) {
            setError("Venue name and street address are required.");
            return;
        }
        const payload = {
            name: form.name.trim(),
            venueType: form.venueType.trim(),
            address: form.address.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            country: form.country.trim(),
            parking: form.parking.trim(),
            entryNotes: form.entryNotes.trim(),
            description: form.description.trim(),
            ...(form.capacity !== "" ? { capacity: Number(form.capacity) } : {}),
            ...(form.costPerDay !== "" ? { costPerDay: Number(form.costPerDay) } : {}),
        };

        setSavingVenue(true);
        try {
            if (editingVenueId) {
                await dispatch(updateVenue({ id: editingVenueId, payload })).unwrap();
                setFeedback("Venue updated successfully.");
            } else {
                const res = await dispatch(createVenue(payload)).unwrap();
                setFeedback(
                    res?.reused
                        ? "Venue already existed and was linked to your list."
                        : "Venue added to your saved venues."
                );
            }
            setModalOpen(false);
            setForm(EMPTY_VENUE_FORM);
            setEditingVenueId(null);
            setTimeout(() => setFeedback(""), 4000);
        } catch (err) {
            setError(
                typeof err === "string"
                    ? err
                    : err?.message || "Failed to save venue details."
            );
        } finally {
            setSavingVenue(false);
        }
    };

    const handleConfirmRemove = async () => {
        if (!venueToRemove) return;
        setRemoving(true);
        setError("");
        try {
            await dispatch(deleteVenue(venueToRemove._id)).unwrap();
            setVenueToRemove(null);
            setFeedback("Venue removed from your saved list.");
            setTimeout(() => setFeedback(""), 4000);
        } catch (err) {
            setError(typeof err === "string" ? err : "Failed to remove venue.");
        } finally {
            setRemoving(false);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        Managed Venues ({venues.length})
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                        Add and maintain multiple venues to select them instantly when creating events.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition cursor-pointer self-start sm:self-auto"
                >
                    <AddIcon size={15} />
                    Add Venue
                </button>
            </div>

            {feedback && (
                <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-medium text-teal-800 dark:text-teal-200">
                    {feedback}
                </div>
            )}

            {loading ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-4">Loading venues...</p>
            ) : venues.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30 text-center space-y-1.5">
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        No saved venues yet
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                        Click &ldquo;Add Venue&rdquo; to register auditoriums, halls, studios, or outdoor spaces.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {venues.map((v) => (
                        <div
                            key={v._id}
                            className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/40 flex flex-col justify-between gap-3"
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <LocationIcon size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
                                        <h4 className="font-semibold text-sm text-gray-900 dark:text-gray-100">
                                            {v.name}
                                        </h4>
                                    </div>
                                    {v.venueType && (
                                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                                            {v.venueType}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-gray-600 dark:text-gray-300">
                                    {v.address}
                                    {[v.city, v.state, v.country].filter(Boolean).length > 0
                                        ? `, ${[v.city, v.state, v.country].filter(Boolean).join(", ")}`
                                        : ""}
                                </p>
                                {(v.capacity || v.costPerDay !== undefined) && (
                                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                        {v.capacity ? `Capacity: ${v.capacity}` : ""}
                                        {v.capacity && v.costPerDay !== undefined && v.costPerDay !== null ? " • " : ""}
                                        {v.costPerDay !== undefined && v.costPerDay !== null ? `Base Cost/Day: ${v.costPerDay}` : ""}
                                    </p>
                                )}
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200/70 dark:border-gray-700/60">
                                <button
                                    type="button"
                                    onClick={() => openEditModal(v)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 cursor-pointer"
                                >
                                    <EditIcon size={13} />
                                    Edit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setVenueToRemove(v)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                >
                                    <DeleteIcon size={13} />
                                    Remove
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Add / Edit Venue Modal */}
            <Modal
                isOpen={modalOpen}
                onClose={() => {
                    if (!savingVenue) {
                        setModalOpen(false);
                        setError("");
                    }
                }}
                title={editingVenueId ? "Edit Saved Venue" : "Add New Venue"}
                subtitle="Venues saved here can be selected directly in Create Event."
                maxWidth="max-w-lg"
                loading={savingVenue}
                footer={
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 w-full">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            disabled={savingVenue}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="organization-venue-form"
                            disabled={savingVenue}
                            className="px-5 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition cursor-pointer disabled:opacity-50"
                        >
                            {savingVenue ? "Saving..." : editingVenueId ? "Update Venue" : "Create Venue"}
                        </button>
                    </div>
                }
            >
                <Form id="organization-venue-form" onSubmit={handleSubmit} className="space-y-3.5">
                    {error && (
                        <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-lg text-xs font-medium">
                            {error}
                        </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="Venue Name *"
                            required
                            value={form.name}
                            onChange={(val) => setForm((p) => ({ ...p, name: val }))}
                            placeholder="Grand Convention Hall"
                        />
                        <Input
                            label="Venue Type"
                            value={form.venueType}
                            onChange={(val) => setForm((p) => ({ ...p, venueType: val }))}
                            placeholder="Auditorium / Stadium / Studio"
                        />
                    </div>
                    <Input
                        label="Street Address *"
                        required
                        value={form.address}
                        onChange={(val) => setForm((p) => ({ ...p, address: val }))}
                        placeholder="100 Civic Center Plaza"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <Input
                            label="City"
                            value={form.city}
                            onChange={(val) => setForm((p) => ({ ...p, city: val }))}
                            placeholder="Mumbai"
                        />
                        <Input
                            label="State"
                            value={form.state}
                            onChange={(val) => setForm((p) => ({ ...p, state: val }))}
                            placeholder="Maharashtra"
                        />
                        <Input
                            label="Country"
                            value={form.country}
                            onChange={(val) => setForm((p) => ({ ...p, country: val }))}
                            placeholder="India"
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="Capacity"
                            type="number"
                            min={1}
                            value={form.capacity}
                            onChange={(val) => setForm((p) => ({ ...p, capacity: val }))}
                            placeholder="500"
                        />
                        <Input
                            label="Cost Per Day"
                            type="number"
                            min={0}
                            value={form.costPerDay}
                            onChange={(val) => setForm((p) => ({ ...p, costPerDay: val }))}
                            placeholder="25000"
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="Parking Info"
                            value={form.parking}
                            onChange={(val) => setForm((p) => ({ ...p, parking: val }))}
                            placeholder="Basement Valet Available"
                        />
                        <Input
                            label="Entry Notes"
                            value={form.entryNotes}
                            onChange={(val) => setForm((p) => ({ ...p, entryNotes: val }))}
                            placeholder="Gate 2 VIP Entry"
                        />
                    </div>
                    <Textarea
                        label="Venue Description"
                        rows={3}
                        value={form.description}
                        onChange={(val) => setForm((p) => ({ ...p, description: val }))}
                        placeholder="Describe acoustics, seating layout, or amenities..."
                    />
                </Form>
            </Modal>

            <ConfirmDialog
                isOpen={!!venueToRemove}
                onClose={() => setVenueToRemove(null)}
                onConfirm={handleConfirmRemove}
                title="Remove Saved Venue?"
                message={`Remove "${venueToRemove?.name || ""}" from your saved venues list? Existing events keep their historical venue snapshot.`}
                variant="danger"
                confirmText="Remove Venue"
                cancelText="Cancel"
                loading={removing}
            />
        </div>
    );
}
