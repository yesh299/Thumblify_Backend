# Backend

## NVIDIA image generation

Thumbnail generation uses NVIDIA NIM's Qwen-Image endpoint and returns 1024×1024 square images. Create an API key at [NVIDIA Build](https://build.nvidia.com/settings) and add it to the existing `Backend/.env` file:

```env
NVIDIA_API_KEY=your_nvidia_api_key
```

Keep this key on the backend; do not add it to frontend environment variables or commit it. NVIDIA's hosted API has rate limits, and generation time depends on provider availability.

If Qwen-Image returns HTTP 404, confirm the model is available to your NVIDIA account. Hosted image endpoints may require NVIDIA to enable Public API Endpoints access.
