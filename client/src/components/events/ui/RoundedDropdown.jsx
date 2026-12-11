import Dropdown from "../../Dropdown";

/**
 * Re-exports the shared Dropdown component to ensure a single, unified Dropdown architecture.
 */
export default function RoundedDropdown(props) {
    return <Dropdown variant="form" {...props} />;
}