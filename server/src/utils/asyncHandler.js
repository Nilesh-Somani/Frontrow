/**
 * Async Handler Wrapper
 * Catches async errors and passes them to error middleware
 */
export const asyncHandler = (requestHandler) => {
    return (req, res, next) => {
        Promise.resolve(requestHandler(req, res, next)).catch((err) => next(err));
    };
};
