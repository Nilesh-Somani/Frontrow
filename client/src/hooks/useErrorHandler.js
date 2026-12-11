// Hook to extract error message from API response
export function useErrorHandler() {
  const getErrorMessage = (error) => {
    if (!error) return "An unknown error occurred";

    // If error is ApiError response
    if (error.response?.data) {
      const { data } = error.response;
      if (typeof data === "string") return data;
      if (data.message) return data.message;
      if (data.errors && Array.isArray(data.errors)) {
        return data.errors[0] || "Validation error";
      }
    }

    // If error is a string
    if (typeof error === "string") return error;

    // Default
    return error.message || "An unknown error occurred";
  };

  return { getErrorMessage };
}

export default useErrorHandler;
