// Test runners declare a non-production test environment (D-C): lets the unmanaged unlock of launch-locked flags apply in tests only.
// Tests that prove the undeclared / production behaviour delete or override KIORLY_ENV themselves.
process.env.KIORLY_ENV ??= "test";
