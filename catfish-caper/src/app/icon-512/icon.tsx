import { ImageResponse } from "next/og";

import { IconArt } from "../iconArt";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon512() {
  return new ImageResponse(<IconArt size={512} cell={32} />, size);
}
