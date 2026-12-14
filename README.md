# OMX-ACT: Say It, Watch It, Correct It

Project page for a B.Tech Major Technical Project at IIT Mandi (Sep–Dec 2026): a low-cost simulated robot arm you can
command in plain words or by voice, watch live in the browser, and correct when it fails.

Live page: https://harsh-vsharma.github.io/omx-act/

The source code of the project is in a private repository while the paper is in preparation, and will be released with it.
This repository holds only the static project page.

## Files

- `index.html`, `style.css`, `main.js`: the page. Plain static files, no build step, no external requests except the
  live demo wake-up.
- `assets/`: demo video, poster, social preview image, favicon.
- `404.html`: not-found page. `.nojekyll`: serve files as they are on GitHub Pages.

## What `main.js` does

On load it sends one `no-cors` request to the live demo's `/api/info` so the scale-to-zero container starts while the
visitor reads, and shows a start-up progress bar until the request is answered. It retries every 4 s for up to 180 s.
It skips the wake-up for crawlers and automated browsers.

## Preview locally

    python3 -m http.server 8790

Then open http://localhost:8790/.

## Author

Harsh Vardhan Sharma. Guide: Dr. Deepak Raina.
