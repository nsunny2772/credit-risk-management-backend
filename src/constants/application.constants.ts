export const APPLICATION_ERRORS = {
  APPLICATION_NOT_FOUND: {
    code: "APPLICATION_NOT_FOUND",
    message: "Loan application not found",
  },
  REQUEST_KEY_CONFLICT: {
    code: "REQUEST_KEY_CONFLICT",
    message: "This request key was already used for different loan details",
  },
} as const;
