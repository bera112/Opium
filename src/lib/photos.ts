/**
 * Product photos for the sample wardrobe and the shop catalog, found with Google Images
 * on the stores that sell a matching piece. They are shown from the store's own site
 * (never copied into the app) and each one names and links its store.
 * Items without an entry fall back to their drawn illustration.
 */
import { IS_ARTIFACT } from './platform';

export interface StockPhoto {
  /** The store's product image. */
  url: string;
  /** Store name, shown as the photo credit. */
  store: string;
  /** The product page the photo comes from. */
  page: string;
}

export const PHOTOS: Record<string, StockPhoto> = {
  "own-white-tee": { url: "https://freshcleantees.com/cdn/shop/files/CREWNECKSWhite.jpg?v=1762198919&width=375", store: "Fresh Clean Tees", page: "https://freshcleantees.com/products/white-crew-neck" },
  "own-black-tee": { url: "https://universalworks.com/cdn/shop/files/34412_RECYCLED-BIO-JERSEY_BLACK_1.jpg?v=1771496300&width=1000", store: "Universal Works", page: "https://universalworks.com/products/black-recycled-bio-jersey-core-pocket-tee" },
  "own-oxford": { url: "https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Men-OxfordShirt-LightBlue-100725-Front.jpg?v=1760980653", store: "Thursday Boot Company", page: "https://thursdayboots.com/products/mens-oxford-shirt-light-blue" },
  "own-grey-knit": { url: "https://tricotparis.com/cdn/shop/files/COL_ROND_OV_GRIS.jpg?v=1793291892&width=1000", store: "Tricot Paris", page: "https://tricotparis.com/products/oversized-crewneck-sweater-grey-men" },
  "own-hoodie": { url: "https://cdn.shopify.com/s/files/1/0312/6537/products/PC78HT-Charcoal-F_640x640.jpg.webp?v=1748891087", store: "Merchology", page: "https://www.merchology.com/products/pc78ht-port-company-graphite-pullover" },
  "own-jeans": { url: "https://leftfieldnyc.com/cdn/shop/files/indigoindigo1a.jpg?crop=center&height=300&v=1795640848&width=300", store: "Left Field NYC", page: "https://leftfieldnyc.com/collections/jeans" },
  "own-chinos": { url: "https://abbreviated.com/cdn/shop/files/SlimChino-Chalk_600x.webp?v=1785874373", store: "Abbreviated", page: "https://abbreviated.com/products/slim-chino-pants-for-shorter-men" },
  "own-black-trousers": { url: "https://www.straightdown.com/cdn/shop/files/W520005_chelsea_pant_black_front_1.png?v=1786476785", store: "Straight Down", page: "https://www.straightdown.com/products/chelsea-pant-black" },
  "own-olive-shorts": { url: "https://cdn.shopify.com/s/files/1/0207/9406/files/01_Hero_Shorts_Olive_Flat_15b5c0ff-1979-4a0a-99f2-3ce2e81a61b8.jpg?v=1749546603&width=1000", store: "SPOKE London", page: "https://spoke-london.com/us/products/olive-hero-shorts" },
  "own-white-sneakers": { url: "https://www.beekshop.com/cdn/shop/files/sandpiper-white-4x5-beek-womens-shoes-3.jpg?v=1777016011&width=1000", store: "beek", page: "https://www.beekshop.com/products/sandpiper-white" },
  "own-brown-boots": { url: "https://www.billyreid.com/cdn/shop/files/s27_403-065_oak-street-billy-reid-lakeshore-boot_brown_9.jpg?v=1793645859&width=1000", store: "Billy Reid", page: "https://www.billyreid.com/products/oak-street-x-billy-reid-lakeshore-boot-brown" },
  "own-loafers": { url: "https://moralcode.com/cdn/shop/files/moralcode_jasper_black_01_945f7613-56fe-49ea-a082-bacb8a4d4c63.jpg?v=1774335455", store: "Moral Code Footwear", page: "https://moralcode.com/products/jasper" },
  "own-camel-coat": { url: "https://cdn11.bigcommerce.com/s-2k3abrmqs0/images/stencil/1280x1280/products/2699/21134/BLOCK_11_Camel_Coat_Complete2__36229.1785997509.jpg?c=2", store: "Italian Imports", page: "https://italianimports.com.au/block-11-wool-blend-men-s-beige-coat/" },
  "own-denim-jacket": { url: "https://pexwear.com/cdn/shop/files/Pexwear-Trucker-Jacket-Light-Blue1_ba80ce57-7baa-4e02-adff-6033b45192e6.jpg?v=1773241888&width=1000", store: "Pexwear", page: "https://pexwear.com/products/trucker_jacket_light_blue_denim" },
  "own-beanie": { url: "https://ecualama.com/cdn/shop/products/57_16cf6b35-2125-4b5b-8f23-09e0bcae42dd.jpg?v=1747307233", store: "Ecualama", page: "https://ecualama.com/products/alpaca-wool-beanies-brushed-reversible-colorful-unisex-handmade-in-ecuador" },
  "own-tote": { url: "https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Womens-EverydayTote-Cuero-Large-110824-Front.jpg?v=1731435706", store: "Thursday Boot Company", page: "https://thursdayboots.com/products/womens-everyday-leather-tote-bag-cuero-large" },
  "shop-rust-overshirt": { url: "https://aeroluxuryworks.com/wp-content/uploads/2026/02/Mens-Rust-Corduroy-Overshirt-V22542-scaled.jpeg", store: "Aero Leather", page: "https://aeroluxuryworks.com/product/aero-heritage-corduroy-overshirt-burnt-rust/" },
  "shop-forest-knit": { url: "https://www.ledbury.com/cdn/shop/files/1S20A3-704-The-Forest-Ashton-Half-Zip1-thumb_1_optimized_500.webp?v=1763152666&width=1000", store: "Ledbury", page: "https://www.ledbury.com/products/the-forest-ashton-quarter-zip-sweater" },
  "shop-mustard-hoodie": { url: "https://humaneblanks.com/cdn/shop/files/7F43423A-0DA9-4DB0-A06B-45A3260EBF7A.png?v=1774470036&width=1000", store: "Humane Blanks", page: "https://humaneblanks.com/products/1800-gsm-mustard-yellow-hoodie-with-crdlck%E2%84%A2" },
  "shop-cream-cable": { url: "https://fourobjects.com/cdn/shop/files/ARAN_SWEATER-FOUR-OBJECTS_copy_1800x1800.jpg?v=1796681575", store: "Four Objects", page: "https://fourobjects.com/products/aran-sweater" },
  "shop-pink-oxford": { url: "https://us.drakes.com/cdn/shop/files/DR2A4A22446-08990-1.jpg?v=1721744058&width=1000", store: "Drake's", page: "https://us.drakes.com/products/pink-pinpoint-oxford-cotton-cloth-button-down-shirt-1" },
  "shop-sage-tee": { url: "https://printnatural.com/cdn/shop/files/sage_2ca201ce-b117-4e7a-a6af-dc127a1ae039_2048x.jpg?v=1730488022", store: "Print Natural", page: "https://printnatural.com/products/los-angeles-apparel-garment-dye-tee-1801gd" },
  "shop-cobalt-tee": { url: "https://kokomomo.co/cdn/shop/files/Screenshot2025-10-14at12.52.53PM.png?v=1760473276&width=1000", store: "Koko Momo", page: "https://kokomomo.co/products/adult-solid-boxy-tee-cobalt-blue" },
  "shop-linen-shirt": { url: "https://hippie-world.com/cdn/shop/files/gen_packshot_96340ab3-bd7f-4ad5-a47c-cab734f96c74.jpg?v=1788974931&width=1000", store: "Hippie World", page: "https://hippie-world.com/products/mens-hippie-shirt-linen-classic-collar" },
  "shop-lavender-knit": { url: "https://www.beggxco.com/cdn/shop/files/BeggxCo_Hepburn_Crew_Lavandula_Front.jpg?v=1764931887&width=1000", store: "Begg x Co", page: "https://www.beggxco.com/products/womens-hepburn-lavandula-purple-cashmere-crewneck-sweater" },
  "shop-navy-polo": { url: "https://orlebarbrown.com/cdn/shop/files/ORLEBAR-BROWN-MR-PORTER-BURNHAM-TIE-STITCH-NIGHTFALL_BLUE_282559_FRONT_OB.jpg?v=1777363218&width=1000", store: "Orlebar Brown", page: "https://orlebarbrown.com/en-us/products/burnham-dark-blue-polos-282559" },
  "shop-black-denim": { url: "https://dl1961.com/cdn/shop/files/1166932_RUSSELL_SLIM_STRAIGHT_SABLE_2048x.jpg?v=1775502450", store: "DL1961", page: "https://dl1961.com/products/russell-slim-straight-jeans-sable" },
  "shop-light-jeans": { url: "https://katinusa.com/cdn/shop/files/katin-fa26-denim-george-64-relaxed-light-indigo-ecom-flat-lay-01-front-v2.jpg?crop=center&height=1200&v=1787450765&width=1000", store: "Katin USA", page: "https://katinusa.com/products/george-64-relaxed" },
  "shop-grey-wool": { url: "https://cdn2.propercloth.com/pic_tccp/31281_b98dbd942daaa3d334d6b165df26b800_size6.jpg", store: "Proper Cloth", page: "https://propercloth.com/tailored-clothing/allen-light-grey-stretch-wool-trouser-31284.html" },
  "shop-cord-trousers": { url: "https://americantall.com/cdn/shop/files/American-Tall-Men-J1-Stretch-Corduroy-5-Pocket-Pant-Dark-Sand-Off-Fig_22c6c77a-36da-4034-ad2c-504437657d38.jpg?v=1779996127&width=1000", store: "American Tall", page: "https://americantall.com/products/j1-stretch-corduroy-5-pocket-pant-mens-in-dark-sand" },
  "shop-track-pants": { url: "https://sportyandrich.com/cdn/shop/files/BOLDLOGOCRISPTRACKPANTFADEDBLACK_WHITE-1_2420bb19-4eba-4a17-9299-b366a9231a6e.png?v=1795041380", store: "Sporty & Rich", page: "https://sportyandrich.com/products/baki-bold-logo-crisp-track-pant-faded-black-white-fw26-90s-streetwear" },
  "shop-khaki-shorts": { url: "https://petermanningnyc.com/cdn/shop/files/ATP06206-Edit_bb36c9e4-9579-4590-bfc3-992355ceec7f_2000x.jpg?v=1713863348", store: "Peter Manning", page: "https://petermanningnyc.com/products/cargo-shorts-tan" },
  "shop-navy-skirt": { url: "https://gabrielahearst.com/cdn/shop/files/3263036_DUGALD_SKIRT_NAVY.jpg?v=1759773716&width=800", store: "Gabriela Hearst", page: "https://gabrielahearst.com/products/dugald-pleated-skirt-electric-navy-aloe-linen" },
  "shop-black-slip": { url: "https://www.baacal.com/cdn/shop/files/underitalljerseyslipdressBlackL_2048x.jpg?v=1773680666", store: "Baacal", page: "https://www.baacal.com/products/under-it-all-slip-dress-black" },
  "shop-terracotta-dress": { url: "https://cdn.platform.next/common/items/default/default/itemimages/3_4Ratio/product/lge/G54886s2.jpg", store: "Reiss", page: "https://www.reiss.com/us/en/style/su943975/g54886" },
  "shop-olive-bomber": { url: "https://jack1t.com/cdn/shop/files/M111OUA11016G35_OBERONTECHBOMBER_DUSTYOLIVE-M.png?v=1789586957&width=1000", store: "JACK1T", page: "https://jack1t.com/en-us/products/mens-olive-bomber-jacket-oberon-tech-dusty-olive" },
  "shop-trench": { url: "https://eu.aimeleondore.com/cdn/shop/files/SS26WJ043_WOMEN_SLINENTRENCH_NATURAL_1_1200x.jpg?v=1780072696", store: "Aimé Leon Dore EU", page: "https://eu.aimeleondore.com/products/linen-trench-coat" },
  "shop-leather-jacket": { url: "https://www.schottnyc.com/cdn/shop/files/P613S_BLK_FRT.jpg?v=1768416330&width=1000", store: "Schott N.Y.C.", page: "https://www.schottnyc.com/products/118-classic-perfecto-leather-motorcycle-jacket" },
  "shop-navy-blazer": { url: "https://lucafaloni.com/_next/image?url=https%3A%2F%2Flucafaloni.centracdn.net%2Fclient%2Fdynamic%2Fimages%2F342_d96eceec81-layer-450-full.jpg&w=1080&q=85", store: "Luca Faloni", page: "https://lucafaloni.com/en/ca/shop/navy-blue-wool-travel-blazer" },
  "shop-red-puffer": { url: "https://img01.ztat.net/article/spp-media-p1/db012e02b7374b74be7d406c27557dd3/1741fd35c3a04b9887223ed29c46798b.jpg?imwidth=762&filter=packshot", store: "Zalando", page: "https://en.zalando.de/massimo-dutti-puffer-down-jacket-with-toggle-button-detailing-down-coat-dark-red-m3i21u1m6-g11.html" },
  "shop-runners": { url: "https://www.millcityrunning.com/cdn/shop/files/1_1177538-GCTC_edce65ee-ca63-4320-b9f8-1ef47ca8ba95.png?v=1792973096&width=1000", store: "Mill City Running", page: "https://www.millcityrunning.com/collections/footwear" },
  "shop-chunky": { url: "https://chinasquad.com/cdn/shop/files/31ef5b322b9e66f44f71f628cc12d29e.jpg?v=1745748497&width=1000", store: "chinasquad", page: "https://chinasquad.com/products/off-white-chunky-casual-sneakers-1" },
  "shop-chelsea": { url: "https://nicksboots.com/cdn/shop/files/IMG_0397.jpg?v=1761756532&width=1000", store: "Nicks Boots", page: "https://nicksboots.com/products/chelsea-6-5-ee-ready-to-ship" },
  "shop-suede-loafers": { url: "https://shopavara.com/cdn/shop/files/Camel-Faux-Suede-Boat-Shoes-1405.webp?v=1779975016&width=1000", store: "Avara", page: "https://shopavara.com/products/camel-faux-suede-boat-shoes" },
  "shop-black-tote": { url: "https://www.victoriassecret.com/p/874x1165/png/zz/26/04/15/01/1128578654A2_OF_DET.jpg", store: "Victoria's Secret", page: "https://www.victoriassecret.com/us/pink/accessories-catalog/5000011250?choice=54A2&genericId=11285786" },
  "shop-camel-scarf": { url: "https://assets.loft.com/image/upload/t_fullpdp/v1787930456/LO/742721_7703", store: "Loft", page: "https://www.loft.com/accessories-shoes/wraps-scarves/catl000025/knit-triangle-scarf/742721.html" },
  "shop-navy-cap": { url: "https://flyingcross.com/cdn/shop/files/uniformsnapback_front.png?v=1737408063&width=1000", store: "Flying Cross", page: "https://flyingcross.com/products/uniform-snapback-hat" },
  "shop-forest-beanie": { url: "https://dw.cartersstorefront.com/dw/image/v2/AAMK_PRD/on/demandware.static/-/Sites-carters_master_catalog/default/dw86f1b44c/productimages/1W017210_1.jpg?sw=1200", store: "Carter's", page: "https://www.carters.com/p/baby-ribbed-beanie-dark-green/V_1W017210" },
  "shop-silk-blouse": { url: "https://scdn.speedsize.com/e5740c5a-e31c-4a4a-b4c6-f10b99aa94a9/lagence.com/cdn/shop/files/40223CLZ_TYLER_IVORY_FLAT.png?crop=region&crop_height=1988&crop_left=86&crop_top=86&crop_width=1000&v=1788560330&width=1000", store: "L'Agence", page: "https://lagence.com/products/tyler-silk-blouse-ivory" },
  "shop-puff-blouse": { url: "https://image.hm.com/assets/hm/c7/bf/c7bf58681e8b258e24d8cb938e9f26744626954c.jpg", store: "H&M", page: "https://www2.hm.com/en_us/productpage.1315669001.html" },
  "shop-camel-cardigan": { url: "https://calistarow.com/cdn/shop/files/chunky-knit-button-cardigan-women-camel-off.png?v=1796854893&width=1000", store: "CalistaRow", page: "https://calistarow.com/products/chunky-knit-button-cardigan-women-camel" },
  "shop-floral-midi": { url: "https://overthemoon.com/cdn/shop/files/gardenia-midi-dress-in-pink_1024x1024.jpg?v=1787068933", store: "Over The Moon", page: "https://overthemoon.com/products/gardenia-maxi-pink" },
  "shop-black-jumpsuit": { url: "https://www.juicybodygoddess.com/cdn/shop/files/rn-image_picker_lib_temp_2449e6fe-19a4-423e-ae72-48c32820d374.jpg?v=1788960019&width=1000", store: "Juicy Body Goddess", page: "https://www.juicybodygoddess.com/products/switch-it-up-wide-leg-jumpsuit" },
  "shop-denim-skirt": { url: "https://www.fbrq.com/cdn/shop/files/7db58337-69ac-4c9f-bd8c-f9719ef4cb86.jpg?v=1784526127&width=1000", store: "Fabrique", page: "https://www.fbrq.com/en-eu/products/quilla-a-line-midi-skirt-in-cotton-denim-washed-blue-denim" },
  "shop-black-midi-skirt": { url: "https://rixolondon.com/cdn/shop/files/020.01070.422.00039_Crystal_Skirt_Solid_Black_Flatlay.jpg?v=1759319945&width=800", store: "RIXO", page: "https://rixolondon.com/en-us/products/crystal-black" },
  "shop-black-heels": { url: "https://ninewest.com/cdn/shop/files/9eaaf2e4ab7309d17ff27a897a3b223d986a6a7d.jpg?v=1772749288&width=1000", store: "Nine West", page: "https://ninewest.com/products/fresh-pointy-toe-pumps-in-black-leather" },
  "shop-nude-heels": { url: "https://larroude.com/cdn/shop/files/L471-BIAN-SAND-2746_4.webp?v=1776363718&width=1000", store: "Larroude", page: "https://larroude.com/products/sand-bianca-low-sandal-patent-leather" },
  "shop-ballet-flats": { url: "https://assemblylabel.com/cdn/shop/files/Maeve-Leather-Ballet-Flat-Black-1_600x.jpg?v=1787102869", store: "Assembly Label", page: "https://assemblylabel.com/products/maeve-leather-ballet-flat-black" },
  "shop-tan-sandals": { url: "https://images.quince.com/1itfNxe9mHa8NcXOvnqozs/1002da0ab0745dc82dbe047bf0795a45/W--429-COG-110_EDITED.jpg?w=1000&q=60", store: "Quince", page: "https://www.quince.com/women/italian-leather-platform-slide-sandal?color=cognac" },
  "shop-brown-belt": { url: "https://www.billykirk.com/cdn/shop/products/ATP00879-Edit.jpg?v=1739394027&width=1000", store: "Billykirk", page: "https://www.billykirk.com/products/no-222-harness-buckle-belt-tan" },
};

/**
 * The image and credit fields for a sample or shop item, if it has a photo. The artifact
 * build can't load pictures from other sites, so it ships small transparent cut-outs of these photos
 * as its own files (see scripts/artifact-assets.mjs).
 */
export function photoFields(id: string): { image: string; imageCredit: { name: string; url: string } } | undefined {
  const photo = PHOTOS[id];
  if (!photo) return undefined;
  return { image: IS_ARTIFACT ? `cutouts/${id}.webp` : photo.url, imageCredit: { name: photo.store, url: photo.page } };
}
