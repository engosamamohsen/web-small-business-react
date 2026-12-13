import SwiperBanner from "./SwiperBanner";
// import { revalidateTime } from "@/constants/constansts";

interface HeroProps {
  bannerData: any[];
  /** "h2" on a category page, whose own <h1> is the category's name (SEO round 3, D1). */
  headingLevel?: "h1" | "h2";
}

export default function Hero({ bannerData, headingLevel = "h1" }: HeroProps) {
  if (bannerData?.length) {
    return <SwiperBanner response={{ bannerData, isSuccess: true }} headingLevel={headingLevel} />;
  }

  return null;
}
