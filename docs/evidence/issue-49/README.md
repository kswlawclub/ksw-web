# Media Library: observed local UI

Source checkpoint: `7fb48b548e69ef99ab5b4ac10e64fc0e9b06cd00`. These are
viewport screenshots of the actual Next `/admin/media` route, not the Gallery
or a standalone rendering of the picker.

| Viewport | Library header and Back | Upload form with preview and Save | Draft slot with new selection |
| --- | --- | --- | --- |
| 375 x 667 | [Library](library-375.png) | [Upload](upload-375.png) | [Draft](draft-375.png) |
| 390 x 844 | [Library](library-390.png) | [Upload](upload-390.png) | [Draft](draft-390.png) |
| 1440 x 900 | [Library](library-1440.png) | [Upload](upload-1440.png) | [Draft](draft-1440.png) |

At each size, the runner hit-tested and clicked Back, reached the actual
`/admin` dashboard, then reopened the library from its navigation link. In
the upload dialog it chose a local image, filled the title/category, checked
public-image approval, observed the preview and clicked Save. The UI received
a synthetic success acknowledgement. At 375 x 480 it also hit-tested Save
at both ends of the scrollable form. In draft mode it chose the Life feature
slot and a different asset; the pressed state and enabled draft-save control
confirmed selection. No draft write was needed. None of the nine views had
horizontal document overflow.

**Isolation and limits.** The real router, layouts, pages, image elements,
workspace and styles ran in a disposable env-file-free Next development
compilation on loopback. Only the action boundary supplied synthetic assets,
slot state and acknowledgement; thumbnails and session were synthetic.
Development indicators were disabled. Headless Chromium used a temporary
profile and a fresh context per size. Both processes were restricted to
loopback, with no external page requests observed. This checks navigation,
layout and client interaction, not durable persistence, provider credentials,
hosted access control, Production or Owner UAT.
