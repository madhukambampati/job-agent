# Autofill architecture

The MV3 extension uses activeTab, scripting and local storage. Users separately approve an exact origin, then scan its active tab. Reviewed fields are tied to the specific browser document, field index, recognized label and field key. The extension fills only checked, empty visible contact inputs and an exact-match country dropdown. Forms that post to a different origin require manual handling. Login, one-time-code, challenge and sensitive field handling remain manual. It never reads the values of unrelated fields out of the application page. Unsupported portals remain manual. The extension can store up to five deliberately approved resumes of at most 1 MB each. It can download the chosen version for the user to attach.

Portal-specific compatibility has not been certified. Start with a controlled form. Browser-provided file attachment, radio, additional dropdowns, screening and multistep flows require separate validation and permissions.
