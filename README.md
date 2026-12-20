<header> Rast Downloader</header>

is my project that lets users self-host a simple web downloader with minimal setup. Paste a link, pick a quality, download. It started as a TikTok downloader and grew into a multi-platform one, powered by yt-dlp and packaged with Docker so everything it needs comes up with one command.

Supported Platforms

<img src="https://cdn.simpleicons.org/tiktok" height="18" alt="tiktok"> TikTok (videos and photo slideshows)

<img src="https://cdn.simpleicons.org/youtube" height="18" alt="youtube"> YouTube and Shorts (needs cookies, see below)

<img src="https://cdn.simpleicons.org/instagram" height="18" alt="instagram"> Instagram

<img src="https://cdn.simpleicons.org/facebook" height="18" alt="facebook"> Facebook

<img src="https://cdn.simpleicons.org/x" height="18" alt="x"> X / Twitter

<img src="https://cdn.simpleicons.org/capcut" height="18" alt="capcut"> CapCut

<img src="https://cdn.simpleicons.org/xiaohongshu" height="18" alt="xiaohongshu"> Xiaohongshu / RedNote

<img src="https://cdn.simpleicons.org/soundcloud" height="18" alt="soundcloud"> SoundCloud

<img src="https://cdn.simpleicons.org/docker" height="18" alt="docker"> Anything else yt-dlp supports, through a generic fallback

Not supported yet: Threads.

Features
-Simple self-hosted web downloader

-One-command Docker deployment

-Quality options for YouTube, MP3 for audio

-TikTok HEVC videos auto-converted to H.264 so they play everywhere

-Preview thumbnails, even from CDNs that block hotlinking

-Lightweight, temporary files clean themselves up

-Screenshot

-Web Interface Example

-Web Interface

#Quick Deploy
1. Docker (Recommended)
Prerequisites
Docker with the Compose plugin
Steps
Clone the repository:
git clone https://github.com/RasstCrypt/tt-downloader.git
cd tt-downloader
Start it:
docker compose up --build -d
Open http://localhost:3921
This starts the app plus a small PO token provider container that YouTube requires. Everything else works right away.

2. Vercel Deployment
[Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FRasstCrypt%2Ftt-downloader)

Notes on Vercel Deployment
Vercel is a leftover from when this was a TikTok-only project. It has no ffmpeg, no yt-dlp, and no persistent storage, plus a 45MB file size limit and a 10 second execution timeout on the free plan. Expect only the simplest TikTok downloads to work there. For everything else, use Docker.

YouTube Cookies
YouTube blocks datacenter IPs, so YouTube and Shorts need cookies from a logged-in account:

Create a throwaway Google account. Do not use your main account, it can get flagged or suspended.
Log in to youtube.com with it and watch a video.
Export cookies with the "Get cookies.txt LOCALLY" browser extension, Netscape format.
Save the file as cookies.txt in the project root, next to docker-compose.yml.
Run docker compose up -d again.
Never commit or share cookies.txt, it is as good as a password. It is already in .gitignore and .dockerignore. Cookies expire eventually; when YouTube quality buttons disappear, export fresh ones and restart the container.

Every platform except YouTube works without cookies.

Configuration
Environment variables, set in docker-compose.yml:

PORT (default 3921) - app port
POT_BASE_URL (default localhost:4416) - PO token provider address
YOUTUBE_COOKIES (default ./cookies.txt) - cookies file path
Updating
YouTube changes its rules often. When downloads start failing, rebuild first, it pulls the latest yt-dlp:

git pull
docker compose up --build -d
docker image prune -f
Sponsor
If this project saved you some time, consider supporting it. Sponsorships go toward keeping a demo server online and fixing things when platforms change their rules again.

[![Sponsor on GitHub](https://img.shields.io/badge/Sponsor-GitHub%20Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/RasstCrypt)

[![Saweria](https://img.shields.io/badge/Saweria-Support-f59e0b?logoColor=white)](https://saweria.co/rastcrypt)

License
Apache-2.0

