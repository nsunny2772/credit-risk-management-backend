export const policySearch = `
CREATE INDEX policy_versions_search_idx ON credit_risk.policy_versions
USING GIN (to_tsvector('english', title || ' ' || passage));
`;
