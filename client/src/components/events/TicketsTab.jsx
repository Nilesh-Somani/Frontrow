import { AddIcon, DeleteIcon } from "../Icon";
import Dropdown from "../Dropdown";
import { Input, Select } from "../../ui";
import { COMPREHENSIVE_CURRENCIES } from "../../utils/preferenceDatasets";

const TicketsTab = ({
    errors,
    clearError,
    registerField,
    tickets,
    setTickets,
    addTicket,
    currency = "INR",
    setCurrency,
    currencyRateMode = "live",
    setCurrencyRateMode,
    payoutConfig = {},
    setPayoutConfig,
}) => {
    const updatePayout = (patch) => {
        setPayoutConfig?.((prev) => ({ ...(prev || {}), ...patch }));
    };

    const updatePayoutBank = (field, val) => {
        setPayoutConfig?.((prev) => ({
            ...(prev || {}),
            bank: { ...(prev?.bank || {}), [field]: val },
        }));
    };

    const updatePayoutUpi = (field, val) => {
        setPayoutConfig?.((prev) => ({
            ...(prev || {}),
            upi: { ...(prev?.upi || {}), [field]: val },
        }));
    };

    const primaryMethod = payoutConfig?.primaryMethod || "bank";
    const payoutSchedule = payoutConfig?.payoutSchedule || "after_event";
    const useDefaultMethod = payoutConfig?.useDefaultMethod !== false;

    return (
        <div
            className="space-y-6"
            ref={registerField("tickets")}
        >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Ticket Types *</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Configure ticket pricing, original currency, exchange rate mode, and payout settlement.</p>
                </div>
                <button
                    type="button"
                    onClick={addTicket}
                    className="font-medium rounded-lg transition-all duration-200 whitespace-nowrap cursor-pointer border-2 border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 dark:hover:text-white px-6 py-3 text-base flex items-center gap-1 self-start sm:self-auto"
                >
                    <AddIcon className="mr-2" />
                    Add Ticket Type
                </button>
            </div>

            {/* Event Original Currency & Exchange Rate Mode */}
            <div className="bg-purple-50/60 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                    <label htmlFor="event-original-currency" className="block text-sm font-medium text-gray-800 dark:text-gray-200 mb-1.5">
                        Event Original Currency *
                    </label>
                    <Dropdown
                        id="event-original-currency"
                        value={currency}
                        onChange={(c) => {
                            setCurrency?.(c);
                            setTickets((prev) =>
                                prev.map((t) => ({ ...t, currency: c, originalCurrency: c }))
                            );
                        }}
                        options={COMPREHENSIVE_CURRENCIES}
                        width="w-full"
                        searchable={true}
                        searchPlaceholder="Search currency..."
                        variant="form"
                    />
                    <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                        Canonical identifier stored on the event and every ticket tier in DB.
                    </p>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-800 dark:text-gray-200 mb-1.5">
                        Currency Conversion Rate Mode
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                        <button
                            type="button"
                            onClick={() => setCurrencyRateMode?.("live")}
                            className={`px-3 py-2.5 rounded-lg border text-left transition cursor-pointer ${
                                currencyRateMode === "live"
                                    ? "border-purple-600 bg-white dark:bg-gray-800 ring-1 ring-purple-500 text-purple-700 dark:text-purple-300"
                                    : "border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-900/40 text-gray-600 dark:text-gray-400"
                            }`}
                        >
                            <div className="text-xs font-bold">Live Exchange Rates</div>
                            <div className="text-[11px] opacity-80 mt-0.5">Converts dynamically using live rates</div>
                        </button>
                        <button
                            type="button"
                            onClick={() => setCurrencyRateMode?.("fixed")}
                            className={`px-3 py-2.5 rounded-lg border text-left transition cursor-pointer ${
                                currencyRateMode === "fixed"
                                    ? "border-purple-600 bg-white dark:bg-gray-800 ring-1 ring-purple-500 text-purple-700 dark:text-purple-300"
                                    : "border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-900/40 text-gray-600 dark:text-gray-400"
                            }`}
                        >
                            <div className="text-xs font-bold">Fix Rate at Creation</div>
                            <div className="text-[11px] opacity-80 mt-0.5">Locks today&apos;s rate for this event</div>
                        </button>
                    </div>
                </div>
            </div>

            {errors.tickets && (
                <p className="text-sm text-red-500">
                    At least one ticket type is required
                </p>
            )}

            {tickets.map((ticket, idx) => {
                const hasError = errors[`ticket-${idx}`];

                return (
                    <div
                        key={idx}
                        ref={registerField(`ticket-${idx}`)}
                        className={`p-4 rounded-lg relative border bg-gray-50/40 dark:bg-gray-800/40
                            ${hasError ? "border-red-500" : "border-gray-200 dark:border-gray-700"}`}
                    >
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <h3 className="font-medium text-gray-900 dark:text-gray-100">
                                    Ticket Type {idx + 1}
                                </h3>
                                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                                    {ticket.originalCurrency || ticket.currency || currency}
                                </span>
                            </div>

                            {tickets.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTickets(prev =>
                                            prev.filter((_, i) => i !== idx)
                                        );
                                        clearError(`ticket-${idx}`);
                                    }}
                                    className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 cursor-pointer"
                                >
                                    <DeleteIcon />
                                </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {/* Ticket Name */}
                            <Input
                                label="Ticket Name *"
                                placeholder="General Admission"
                                value={ticket.name}
                                error={hasError && !ticket.name ? "Ticket name is required" : ""}
                                onChange={(val) => {
                                    const updated = [...tickets];
                                    updated[idx] = { ...updated[idx], name: val, currency, originalCurrency: currency };
                                    setTickets(updated);
                                    clearError(`ticket-${idx}`);
                                }}
                            />

                            {/* Price */}
                            <Input
                                label={`Price (${currency}) *`}
                                type="number"
                                min={0}
                                placeholder="50"
                                value={ticket.price}
                                error={
                                    hasError && (ticket.price === "" || ticket.price === undefined)
                                        ? "Price is required"
                                        : ""
                                }
                                onChange={(val) => {
                                    const updated = [...tickets];
                                    updated[idx] = { ...updated[idx], price: val, currency, originalCurrency: currency };
                                    setTickets(updated);
                                    clearError(`ticket-${idx}`);
                                    clearError("ticketValidation");
                                }}
                            />

                            {/* Quantity */}
                            <Input
                                label="Quantity *"
                                type="number"
                                min={1}
                                placeholder="100"
                                value={ticket.quantity}
                                error={
                                    hasError && !ticket.quantity
                                        ? "Quantity is required"
                                        : ""
                                }
                                onChange={(val) => {
                                    const updated = [...tickets];
                                    updated[idx] = { ...updated[idx], quantity: val, currency, originalCurrency: currency };
                                    setTickets(updated);
                                    clearError(`ticket-${idx}`);
                                    clearError("ticketValidation");
                                }}
                            />
                        </div>

                        {hasError && (
                            <p className="mt-2 text-sm text-red-500">
                                All fields are required for this ticket
                            </p>
                        )}
                    </div>
                );
            })}

            {errors.ticketValidation && (
                <p className="text-sm text-red-500 mt-2">
                    {errors.ticketValidation}
                </p>
            )}

            {/* Event Payout & Settlement Transfer Configuration */}
            <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 bg-gray-50/60 dark:bg-gray-900/40 space-y-4">
                <div>
                    <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                        Ticket Proceeds Payout &amp; Settlement
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Payments are collected by the platform gateway and transferred to your selected account after deducting platform charges (10%).
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Select
                        label="Payout Destination"
                        value={useDefaultMethod ? "default" : "custom"}
                        onChange={(val) => updatePayout({ useDefaultMethod: val === "default" })}
                        options={[
                            { label: "Use My Saved Organizer Payout Account", value: "default" },
                            { label: "Specify Account for This Event", value: "custom" },
                        ]}
                        variant="form"
                    />

                    <Select
                        label="Settlement Timing"
                        value={payoutSchedule}
                        onChange={(val) => updatePayout({ payoutSchedule: val })}
                        options={[
                            { label: "Immediate After Event Completion", value: "after_event" },
                            { label: "During Event (Staff & Vendor Advance)", value: "during_event" },
                            { label: "Per Booking (Instant Linked Account)", value: "per_booking" },
                        ]}
                        variant="form"
                    />
                </div>

                {payoutSchedule === "during_event" && (
                    <div className="max-w-xs">
                        <Input
                            label="During-Event Advance Release (%)"
                            type="number"
                            min={10}
                            max={90}
                            value={payoutConfig?.duringEventAdvancePercent ?? 50}
                            onChange={(val) => updatePayout({ duringEventAdvancePercent: Number(val) || 50 })}
                            helperText="Percentage released before/during the event to pay staff & vendors; remainder settles after completion."
                        />
                    </div>
                )}

                {!useDefaultMethod && (
                    <div className="pt-2 space-y-4 border-t border-gray-200 dark:border-gray-700">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => updatePayout({ primaryMethod: "bank" })}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                                    primaryMethod === "bank"
                                        ? "border-purple-600 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300"
                                        : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400"
                                }`}
                            >
                                Bank Transfer (NEFT / IMPS)
                            </button>
                            <button
                                type="button"
                                onClick={() => updatePayout({ primaryMethod: "upi" })}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                                    primaryMethod === "upi"
                                        ? "border-purple-600 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300"
                                        : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400"
                                }`}
                            >
                                UPI Transfer
                            </button>
                        </div>

                        {primaryMethod === "bank" ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Input
                                    label="Account Holder Name"
                                    placeholder="e.g. Acme Events Pvt Ltd"
                                    value={payoutConfig?.bank?.accountHolder || ""}
                                    onChange={(val) => updatePayoutBank("accountHolder", val)}
                                />
                                <Input
                                    label="Bank Name"
                                    placeholder="e.g. HDFC Bank"
                                    value={payoutConfig?.bank?.bankName || ""}
                                    onChange={(val) => updatePayoutBank("bankName", val)}
                                />
                                <Input
                                    label="Account Number"
                                    placeholder="Enter bank account number"
                                    value={payoutConfig?.bank?.accountNumber || ""}
                                    onChange={(val) => updatePayoutBank("accountNumber", val)}
                                />
                                <Input
                                    label="IFSC / Routing Code"
                                    placeholder="e.g. HDFC0001234"
                                    value={payoutConfig?.bank?.ifsc || ""}
                                    onChange={(val) => updatePayoutBank("ifsc", val)}
                                />
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Input
                                    label="UPI VPA ID"
                                    placeholder="e.g. acmeevents@okhdfcbank"
                                    value={payoutConfig?.upi?.vpa || ""}
                                    onChange={(val) => updatePayoutUpi("vpa", val)}
                                />
                                <Input
                                    label="Account Holder Name"
                                    placeholder="Name registered on UPI"
                                    value={payoutConfig?.upi?.accountHolder || ""}
                                    onChange={(val) => updatePayoutUpi("accountHolder", val)}
                                />
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default TicketsTab;
