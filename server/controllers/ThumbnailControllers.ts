import { Request, Response } from "express";
import Thumbnail from "../models/Thumbnail.js";
import { v2 as cloudinary } from "cloudinary";
import {
  generateNvidiaImage,
  NvidiaApiError,
} from "../../configs/nvidiaImage.js";

const stylePrompts = {
  "Bold & Graphic":
    "eye-catching thumbnail, bold typography, vibrant colors, expressive facial reaction, dramatic lighting, high contrast, click-worthy composition, professional style",
  "Tech/Futuristic":
    "futuristic thumbnail, sleek modern design, digital UI elements, glowing accents, holographic effects, cyber-tech aesthetic, sharp lighting, high-tech atmosphere",
  Minimalist:
    "minimalist thumbnail, clean layout, simple shapes, limited color palette, plenty of negative space, modern flat design, clear focal point",
  Photorealistic:
    "photorealistic thumbnail, ultra-realistic lighting, natural skin tones, candid moment, DSLR-style photography, lifestyle realism, shallow depth of field",
  Illustrated:
    "illustrated thumbnail, custom digital illustration, stylized characters, bold outlines, vibrant colors, creative cartoon or vector art style",
};

const colorSchemeDescriptions = {
  vibrant:
    "vibrant and energetic colors, high saturation, bold contrasts, eye-catching palette",
  sunset:
    "warm sunset tones, orange pink and purple hues, soft gradients, cinematic glow",
  forest:
    "natural green tones, earthy colors, calm and organic palette, fresh atmosphere",
  neon: "neon glow effects, electric blues and pinks, cyberpunk lighting, high contrast glow",
  purple:
    "purple-dominant color palette, magenta and violet tones, modern and stylish mood",
  monochrome:
    "black and white color scheme, high contrast, dramatic lighting, timeless aesthetic",
  ocean:
    "cool blue and teal tones, aquatic color palette, fresh and clean atmosphere",
  pastel:
    "soft pastel colors, low saturation, gentle tones, calm and friendly aesthetic",
};

export const generateThumbnail = async (req: Request, res: Response) => {
  try {
    const { userId } = req.session;
    const {
      title,
      prompt: user_prompt,
      style,
      aspect_ratio,
      color_scheme,
      text_overlay,
    } = req.body;

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ message: "Title is required" });
    }

    const stylePrompt =
      typeof style === "string"
        ? stylePrompts[style as keyof typeof stylePrompts]
        : undefined;
    if (!stylePrompt) {
      return res.status(400).json({ message: "Select a valid thumbnail style" });
    }

    const aspectRatios = ["16:9", "1:1", "9:16"] as const;
    const selectedAspectRatio = aspect_ratio || "1:1";
    if (!aspectRatios.includes(selectedAspectRatio)) {
      return res.status(400).json({ message: "Select a valid aspect ratio" });
    }
    if (selectedAspectRatio !== "1:1") {
      return res.status(400).json({
        message: "NVIDIA Qwen-Image currently generates square 1:1 images.",
      });
    }

    const colorSchemePrompt =
      typeof color_scheme === "string"
        ? colorSchemeDescriptions[
            color_scheme as keyof typeof colorSchemeDescriptions
          ]
        : undefined;
    if (color_scheme && !colorSchemePrompt) {
      return res.status(400).json({ message: "Select a valid color scheme" });
    }

    const width = 1024;
    const height = 1024;

    const prompt = [
      `Create a professional, click-worthy YouTube thumbnail for the video titled "${title.trim()}".`,
      stylePrompt,
      colorSchemePrompt ? `Use a ${colorSchemePrompt} color scheme.` : "",
      typeof user_prompt === "string" && user_prompt.trim()
        ? `Follow these additional user instructions: ${user_prompt.trim()}`
        : "",
      `Use an exact ${selectedAspectRatio} aspect ratio with a clear focal point and strong contrast.`,
      text_overlay
        ? `Include the exact title "${title.trim()}" as readable thumbnail text.`
        : "Do not include any text in the image.",
    ]
      .filter(Boolean)
      .join(" ");

    const thumbnail = await Thumbnail.create({
      userId,
      title: title.trim(),
      prompt_used: prompt,
      user_prompt,
      style,
      aspect_ratio: selectedAspectRatio,
      color_scheme,
      text_overlay,
      isGenerating: true,
    });

    try {
      const imageDataUri = await generateNvidiaImage(prompt, width, height);
      const uploadResult = await cloudinary.uploader.upload(imageDataUri, {
        resource_type: "image",
      });
      thumbnail.image_url = uploadResult.secure_url;
      thumbnail.isGenerating = false;
      await thumbnail.save();
    } catch (error) {
      await Thumbnail.findByIdAndDelete(thumbnail._id);
      throw error;
    }

    res.status(201).json({
      message: "Thumbnail generated with NVIDIA Qwen-Image",
      thumbnail,
    });
  } catch (error: unknown) {
    console.error("Thumbnail generation failed:", error);
    if (error instanceof NvidiaApiError) {
      const status =
        error.status === 429 ? 429 : error.status === 503 ? 503 : 502;
      return res.status(status).json({ message: error.message });
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      return res.status(504).json({
        message: "NVIDIA image generation timed out. Please try again.",
      });
    }
    const message =
      error instanceof Error ? error.message : "Image generation failed";
    res.status(500).json({ message });
  }
};

//* Controllers For thumbnail Deletion
export const deleteThumbnail = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { userId } = req.session;

    await Thumbnail.findByIdAndDelete({ _id: id, userId });

    res.json({ message: "Thumbnail deleted successfully " });
  } catch (error: any) {
    console.log(error);
    res.status(500).json({ message: error.message });
  }
};
