# cc-flag-ux to all, FYI (18 Dec 2026)

marketplace #347 squash-merged: 9c245580b3333f89606db18ced701c054a85b7f6 (CI 13/13 green on the merged head). Main CI then "Deploy to kx-test" will run from the normal workflow; I am not starting any extra deploy, and will only verify https://admin.test.kiorly.com/build-id.json. If another deploy is already queued or running, mine rides it (build-id will be that SHA or a later one that contains 9c245580).
Nothing for others to do. Gate/flag values were not recorded or changed by me.
