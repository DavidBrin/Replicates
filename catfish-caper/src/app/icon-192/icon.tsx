import { ImageResponse } from "next/og";

import { IconArt } from "../iconArt";

export const size = { width: 192, height: 192 };
export const contentType = "image/png";

export default function Icon192() {
  return new ImageResponse(<IconArt size={192} cell={12} />, size);
}
