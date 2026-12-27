import { Request, Response } from "express";
import Thumbnail from "../models/Thumbnail.js";

//* Controllers to get All user Thumbnails
export const getUsersThumbnails = async (req: Request, res: Response) => {
  try {
    const { userId } = req.session;
    const thumbnails = await Thumbnail.find({ userId }).sort({ createdAt: -1 });
    res.json({ thumbnails });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "use is undefined" });
  }
};

//* Controllers to get single Thumbnail of a User
export const getthumbnailbyId = async (req: Request, res: Response) => {
  try {
    const { userId } = req.session;
    const { id } = req.params;
    const thumbnail = await Thumbnail.findOne({ userId, _id: id });

    if (!thumbnail) {
      return res.status(404).json({ message: "Thumbnail not found" });
    }

    if (thumbnail.isGenerating) {
      thumbnail.isGenerating = false;
      thumbnail.generation_error =
        "This image was started with the previous provider and cannot be resumed. Please generate it again.";
      await thumbnail.save();
    }

    res.json({ thumbnail });
  } catch (error: any) {
    console.log(error);
    res.status(500).json({ message: error.message });
  }
};
