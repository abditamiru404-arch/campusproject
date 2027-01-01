// src/controllers/featureFlagController.js
import {FeatureFlag} from "../model/FeatureFlag.js";

// GET all feature flags (for admin panel)
export const getAllFeatures = async (req, res) => {
  try {
    const features = await FeatureFlag.findAll();
    res.json(features);
    
  } catch (error) {
    console.error("Error fetching feature flags:", error.message);
    res.status(500).json({
      success: false,
      message: "Unable to load feature flags. Please try again later.",
    });
  }
};

// TOGGLE feature ON / OFF
export const toggleFeature = async (req, res) => {
  try {
    const { feature_key } = req.params;

    const feature = await FeatureFlag.findOne({
      where: { feature_key },
    });

    if (!feature) {
      return res.status(404).json({ message: "Feature not found" });
    }

    // ✅ Proper boolean toggle
    feature.is_active = !feature.is_active;

    await feature.save();

    res.json({
      feature_key: feature.feature_key,
      is_active: feature.is_active, // true / false
      message: "Feature status updated",
    });
  } catch (error) {
    console.error("Error updating feature flag:", error.message);
    res.status(500).json({
      success: false,
      message: "Unable to update the feature flag. Please try again later.",
    });
  }
};
