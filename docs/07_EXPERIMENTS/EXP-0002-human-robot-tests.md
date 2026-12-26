# EXP-0002: Browser tests that behave like a person

- **Title:** Real touch and scrolling instead of scripted clicks
- **Date:** December 2026
- **Hypothesis:** automated tests miss bugs that people notice at once, because the tests do not move like people.
- **Business problem:** the owner kept finding broken screens after all checks were green.
- **Environment:** SurfingWhale Finance, Playwright, emulator data, phone and laptop sizes.
- **Steps:** took a bug the owner found, wrote a test that scrolls and picks like a person, watched it fail, fixed the app, and looked for the same pattern elsewhere.
- **Expected result:** the new test fails before the fix and passes after it.
- **Actual result:** a dropdown could not be scrolled, only typed into. The old test typed the name, so it passed. The cause was in a shared component used in 61 places.
- **Evidence:** test steps in the application's repository.
- **Cost / time:** human-like steps are slower, so they are short, named, and run one at a time.
- **Limitations and failures:** an emulated phone is not a phone. Keyboard and momentum scrolling still need a real device.
- **Conclusion:** use real input for the thing under test, with a busy account, and judge what is visible on the screen.
- **Status:** Verified
- **Next step:** use the same approach in a second application.
