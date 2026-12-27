import { getStore } from "@netlify/blobs";

export const sharedRecipeStore = () => getStore({ name: "shared-recipes", consistency: "strong" });
