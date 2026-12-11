import { forwardRef, useRef } from "react";
import { validateFormElement } from "../utils/formValidation";

/**
 * Custom Accessible Form Component
 *
 * Enforces `noValidate` to suppress native browser HTML5 validation popups
 * and executes `validateFormElement()` on submit so all required or constrained
 * fields display their custom themed `<FormFieldError />` notifications.
 */
const Form = forwardRef(function Form(
    {
        children,
        onSubmit,
        onInvalidForm,
        className = "",
        ...rest
    },
    forwardedRef
) {
    const internalFormRef = useRef(null);

    const handleSubmit = (e) => {
        const formEl = internalFormRef.current || e.currentTarget;
        const isValid = validateFormElement(formEl);
        if (!isValid) {
            e.preventDefault();
            e.stopPropagation();
            onInvalidForm?.(e);
            return;
        }
        onSubmit?.(e);
    };

    return (
        <form
            ref={(node) => {
                internalFormRef.current = node;
                if (typeof forwardedRef === "function") forwardedRef(node);
                else if (forwardedRef) forwardedRef.current = node;
            }}
            noValidate
            onSubmit={handleSubmit}
            className={className}
            {...rest}
        >
            {children}
        </form>
    );
});

export default Form;
