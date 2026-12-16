# Email Signature Generator

## Purpose

Professional email signature generator with 4 HTML templates, photo upload, social media link integration, and live preview in a mock email interface. Outputs table-based inline-styled HTML compatible with all major email clients.

## How It Works

A split-pane interface with a form panel on the left (personal info, contact details, photo, social links, accent color) and a live preview on the right rendered inside a mock email chrome. Signatures use HTML tables with inline styles for maximum email client compatibility. Social profiles are rendered as ordinary HTML text links, without external images.

## Architecture

- **`index.html`** -- Ribbon UI (Home/Template/View tabs), Quick Access Toolbar, backstage menu, form panel, splitter, preview panel, about dialog
- **`controller.js`** -- IIFE with form data gathering, 4 template generators (table-based HTML), photo handling, clipboard operations, SZ OS integration
- **`styles.css`** -- Split-pane layout, form styling, preview mock email chrome, photo area
- **Shared modules** -- `ribbon.js`, `dialog.js`

## Features

### Templates
- **Classic Horizontal** -- Left-aligned with accent-colored vertical divider, photo on left
- **Modern Vertical** -- Center-aligned with photo, horizontal divider, contact info below
- **Compact Minimal** -- Single-line layout with photo thumbnail, all info condensed
- **Bold with Banner** -- Colored header banner with photo, white contact section below

### Personal Information
- Name, job title, company, department fields
- All fields optional -- signature adapts to what's filled in

### Contact Details
- Email (with mailto: link)
- Phone (with tel: link, auto-strips formatting)
- Mobile (with tel: link)
- Website (auto-prepends https:// if needed)

### Photo
- Upload via file browser, drag-and-drop, or SZ VFS file picker
- Live photo preview with selected frame shape
- 7 frame shapes: Circle, Square, Rounded, Hexagon, Hexagon (flat), Diamond, Octagon
- Implemented via CSS clip-path for exotic shapes
- Remove photo button
- Photo embedded as base64 data URL

### Social Media (14 platforms)
- LinkedIn, Twitter/X, GitHub, Instagram, Facebook, YouTube
- Mastodon, Discord, Stack Overflow, Dribbble, Behance, Medium, Twitch, TikTok
- Readable platform-name links in the template's social-link color; no image loading is required
- Toggle social link visibility from View tab

### Social-link compatibility (issue #199)

- Given a populated social profile URL, when any of the four templates is previewed, copied as HTML, or exported, then the signature contains a visible, clickable platform name with the original URL (HTML-escaped). No social link requires SVG, PNG, CSS-generated content, or a remote image request.
- Given multiple populated profiles, when a signature is generated, then each platform appears in the existing order and with the template's existing social-link color and placement (including both rows in the Bold template).
- Given an empty profile field, when a signature is generated, then no link is emitted for that platform. Given the existing View-tab social visibility toggle is off, then all HTML social links are hidden.
- Given the plain-text export, when it is copied, then the existing platform-name and URL format is preserved.
- Text links are intentional: even hosted PNGs may be blocked by recipient image settings. See [linked SVG support](https://www.caniemail.com/features/image-svg/) and [Outlook signature hyperlinks](https://support.microsoft.com/en-us/outlook/mail/how-to-add-and-change-an-email-signature-in-outlook).

### Link destinations

Given a signature with contact or social fields, when any of the four templates is rendered, copied as HTML, or exported as HTML, then its web links use absolute HTTP(S) destinations. Copy Text uses the same destinations. The form values are not rewritten.

- Given LinkedIn `janedoe` and Twitter/X `@jane`, then the links are `https://www.linkedin.com/in/janedoe` and `https://x.com/jane`.
- Given a valid full HTTP(S) URL (including a custom path, query or fragment), then the trimmed URL is kept unchanged; HTML attribute escaping still applies.
- Given a website such as `example.com`, then its destination is `https://example.com` and its HTML label stays as entered. Explicit host/path social URLs and protocol-relative URLs without a scheme acquire HTTPS too.
- Given a simple handle, optionally prefixed by one `@`, then the supported platforms use these profile URL prefixes:

  | Platform | Prefix |
  | --- | --- |
  | LinkedIn | `https://www.linkedin.com/in/` |
  | Twitter/X | `https://x.com/` |
  | GitHub | `https://github.com/` |
  | Instagram | `https://instagram.com/` |
  | Facebook | `https://facebook.com/` |
  | YouTube | `https://youtube.com/@` |
  | Dribbble | `https://dribbble.com/` |
  | Behance | `https://behance.net/` |
  | Medium | `https://medium.com/@` |
  | Twitch | `https://twitch.tv/` |
  | TikTok | `https://tiktok.com/@` |

- Stack Overflow accepts a numeric user ID (`https://stackoverflow.com/users/123`) or a profile URL. Mastodon and Discord require an explicit URL: an account address may not identify the actual Mastodon web host, and a Discord username is not an invite or profile URL.
- Given empty input, an unsupported scheme, or input that cannot be interpreted as a web URL or supported handle, then no web link or plain-text URL is emitted for that field. This is syntax normalization, not an online check that a profile exists.
- Given social icons are hidden, then HTML omits the social links as before; Copy Text still includes the normalized social destinations.

Reference: [LinkedIn public profile URLs](https://www.linkedin.com/help/linkedin/answer/a522735), [X usernames](https://help.x.com/en/managing-your-account/change-x-handle), [YouTube handles](https://support.google.com/youtubecreatorstudio/answer/11585688), [Mastodon WebFinger](https://docs.joinmastodon.org/spec/webfinger/), [URL constructor](https://developer.mozilla.org/en-US/docs/Web/API/URL/URL).

### Accent Color
- Color picker integrated with SZ Desktop color-picker app
- Manual hex input with validation
- Accent color used in template dividers, name, links, and banner

### Export Options
- **Copy HTML** -- Copies table-based HTML to clipboard (with text/html MIME type)
- **Copy Text** -- Copies plain-text version to clipboard
- **Export HTML** -- Downloads or saves complete HTML document via SZ VFS or browser download
- Clipboard fallback for environments without Clipboard API

### UI Features
- Ribbon UI with Home, Template, and View tabs
- Quick Access Toolbar with Copy HTML and Copy Text buttons
- File backstage menu (Copy CSS, Copy HTML, About, Exit)
- Template selection via ribbon radio buttons or form dropdown
- Resizable split pane with draggable splitter (pointer capture)
- Live preview updates on every input change
- With no signature data entered, the selected template displays a labelled example signature using fictional contact details; the form remains empty.
- Mock email interface with From field

### Integration
- SZ OS window management (close via menu)
- SZ Desktop color-picker app integration via postMessage/localStorage
- SZ VFS file picker for photo browsing (ComDlg32.GetOpenFileName)
- SZ VFS file export (ComDlg32.ExportFile)
- Visual styles injection

## User Stories

### Personal Information
- [x] As a user, I can fill in my name, job title, company, and department so that they appear in my email signature
- [x] As a user, I can leave any field blank and the signature adapts so that only relevant information is shown

### Contact Details
- [x] As a user, I can enter my email address and see it rendered as a mailto: link so that recipients can click to email me
- [x] As a user, I can enter my phone and mobile numbers with auto-formatted tel: links so that recipients can click to call
- [x] As a user, I can enter my website URL with auto-prepended https:// so that the link works correctly

### Templates
- [x] As a user, I can choose from 4 signature templates (Classic Horizontal, Modern Vertical, Compact Minimal, Bold with Banner) so that I can pick a style that matches my brand
- [x] As a user, I can switch templates via the form dropdown or ribbon radio buttons so that selection is convenient
- [x] As a user, I can see the signature use inline styles and HTML tables so that it works in all email clients

### Photo
- [x] As a user, I can upload a photo via file browser, drag-and-drop, or SZ VFS file picker so that my signature includes my headshot
- [x] As a user, I can choose from 7 photo frame shapes (circle, square, rounded, hexagon, hexagon flat, diamond, octagon) so that my photo looks distinctive
- [x] As a user, I can see a live photo preview with the selected frame shape so that I know how it will look
- [x] As a user, I can remove my photo so that I can exclude it from the signature
- [x] As a user, I can toggle photo visibility from the View tab so that I can include or exclude it without deleting it

### Social Media
- [x] As a user, I can add links for 14 social media platforms (LinkedIn, Twitter/X, GitHub, Instagram, Facebook, YouTube, Mastodon, Discord, Stack Overflow, Dribbble, Behance, Medium, Twitch, TikTok) so that recipients can find me online
- [x] As a user, I can see readable, clickable platform names without loading remote images so that recipients can identify the links in their email client
- [x] As a user, I can toggle social link visibility from the View tab so that I can show or hide them as needed

### Accent Color
- [x] As a user, I can customize the accent color via a color picker or hex input so that the signature matches my brand colors
- [x] As a user, I can use the SZ Desktop color-picker app integration so that I have a full-featured color selection

### Live Preview
- [x] As a user, I can see a live preview in a mock email interface so that I know exactly how the signature will look
- [x] As a user, I can see the preview update on every input change so that feedback is instant

#### Empty preview (issue #200)
- **Given** a freshly opened or cleared form, including whitespace-only text, **when** the preview updates, **then** it shows a clearly labelled sample signature in the selected template and accent color without populating the form.
- **Given** the sample preview, **when** any personal, contact or social field is filled or a photo is uploaded, **then** the preview uses only the user's data (respecting visibility settings), with no sample content mixed in.
- **Given** user data, **when** the last field or photo is removed or New is selected, **then** the sample returns. Template and appearance changes alone do not count as signature data.
- **Given** a sample preview, **when** Copy HTML, Copy Text or Export HTML is used, **then** the result contains only actual signature data, never the sample or its label. The mock From field continues to reflect actual data or its existing fallback.

Sample addresses use the reserved example.com domain (RFC 2606 / RFC 6761).

### Export
- [x] As a user, I can copy the HTML signature to clipboard (with text/html MIME type) so that I can paste it into my email client settings
- [x] As a user, I can copy a plain-text version to clipboard so that I can use it in text-only contexts
- [x] As a user, I can export as a complete HTML document file so that I can save it for later

### User Interface
- [x] As a user, I can use a Ribbon UI with Home, Template, and View tabs so that features are organized
- [x] As a user, I can use a Quick Access Toolbar with Copy HTML and Copy Text buttons so that common actions are one click away
- [x] As a user, I can resize the split pane with a draggable splitter so that I can allocate space between the form and preview
- [x] As a user, I can reset all fields to start fresh so that I can create a new signature from scratch
- [x] As a user, I can see an About dialog via the backstage menu so that I can learn about the application

### Planned Features
- [ ] As a user, I can save and load signature profiles so that I can maintain multiple signatures
- [ ] As a user, I can preview the signature in dark mode so that I can see how it looks on dark email clients
- [ ] As a user, I can add a company logo in addition to a personal photo so that I can include branding
- [ ] As a user, I can add a custom disclaimer or legal text below the signature so that I meet compliance requirements
- [ ] As a user, I can customize the font family used in the signature so that it matches my brand typography
