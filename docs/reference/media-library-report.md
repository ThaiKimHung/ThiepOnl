# Media library (C3)

The editor lists locally mirrored reference images, audio and video alongside personal uploads. Search, type and source filters and pagination are available. Images can be placed in either cover or appended to the album; audio can be selected as background music. Reference items are marked as demo material with unverified reuse rights; the six existing music choices remain available with their existing credits in `public/music/CREDITS.md`.

Cover cropping uses a canvas for both the visible preview and output, with aspect ratio, zoom and position controls. Saving uploads a new PNG and leaves the original file intact. Videos can be previewed in the library; the wedding card has no video field to insert them into.

The browser test uses the test server's temporary data directory and mocks media and uploads. The initial run was blocked by the sandbox denying the server's listen operation; it must be run in an environment allowing local listeners.
