/**
 * Product photos for the sample wardrobe and the shop catalog, found with Google Images
 * on the stores that sell a matching piece. They are shown from the store's own site
 * (never copied into the app) and each one names and links its store.
 * Items without an entry fall back to their drawn illustration.
 */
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
  "own-black-tee": { url: "https://content.moss.co.uk/images/extraextralarge/966644715_01.jpg", store: "Moss Bros", page: "https://us.mossbros.com/moss-bros-black-crew-neck-t-shirt-966644715" },
  "own-oxford": { url: "https://monksofmethod.com/cdn/shop/files/MCQ-EW-Collar_1.jpg?v=1785919418", store: "Monks of Method", page: "https://monksofmethod.com/products/cardiff-classic-oxford-shirt" },
  "own-grey-knit": { url: "https://www.pakaapparel.com/cdn/shop/files/W_OG_Crew_Willow_PDP_1_600x.webp?v=1773073678", store: "Paka Apparel", page: "https://www.pakaapparel.com/products/womens-original-crew-sweater" },
  "own-hoodie": { url: "https://cdn.shopify.com/s/files/1/0312/6537/products/PC78HT-Charcoal-F_640x640.jpg.webp?v=1748891087", store: "Merchology", page: "https://www.merchology.com/products/pc78ht-port-company-graphite-pullover" },
  "own-jeans": { url: "https://leftfieldnyc.com/cdn/shop/files/indigoindigo1a.jpg?crop=center&height=300&v=1795640848&width=300", store: "Left Field NYC", page: "https://leftfieldnyc.com/collections/jeans" },
  "own-chinos": { url: "https://fahertybrand.com/cdn/shop/files/MBU2605-SLL_003_Web.jpg?v=1776097959&width=1000", store: "Faherty Brand", page: "https://fahertybrand.com/products/beach-chino-pant-shell-stone" },
  "own-black-trousers": { url: "https://alcltd.com/cdn/shop/files/HIRSH_PANT_BLK_1899_03_e5728a31-660d-4392-8c29-d56ed59013f3.jpg?v=1757967333&width=1000", store: "A.L.C.", page: "https://alcltd.com/products/hirsh-pant-black-1" },
  "own-olive-shorts": { url: "https://cdn.shopify.com/s/files/1/0207/9406/files/01_Hero_Shorts_Olive_Flat_15b5c0ff-1979-4a0a-99f2-3ce2e81a61b8.jpg?v=1749546603&width=1000", store: "SPOKE London", page: "https://spoke-london.com/us/products/olive-hero-shorts" },
  "own-white-sneakers": { url: "https://www.beekshop.com/cdn/shop/files/sandpiper-white-4x5-beek-womens-shoes-3.jpg?v=1777016011&width=1000", store: "beek", page: "https://www.beekshop.com/products/sandpiper-white" },
  "own-brown-boots": { url: "https://www.blundstone.com/cdn/shop/files/product-image_2026-10-28_2428-USA_l_men_slider_3.jpg?v=1793257987", store: "Blundstone", page: "https://www.blundstone.com/products/brown-premium-leather-lace-up-boots-mens-style-2428" },
  "own-camel-coat": { url: "https://cdn11.bigcommerce.com/s-2k3abrmqs0/images/stencil/1280x1280/products/2699/21134/BLOCK_11_Camel_Coat_Complete2__36229.1785997509.jpg?c=2", store: "Italian Imports", page: "https://italianimports.com.au/block-11-wool-blend-men-s-beige-coat/" },
  "own-denim-jacket": { url: "https://cdn.sanity.io/images/v8kybopt/production/eb58da9188399187462d160634635f37eb791e86-2000x2500.png?w=900&h=1125&fit=max&auto=format", store: "Tecovas", page: "https://www.tecovas.com/products/mens-classic-denim-trucker-jacket" },
  "own-beanie": { url: "https://ecualama.com/cdn/shop/products/57_16cf6b35-2125-4b5b-8f23-09e0bcae42dd.jpg?v=1747307233", store: "Ecualama", page: "https://ecualama.com/products/alpaca-wool-beanies-brushed-reversible-colorful-unisex-handmade-in-ecuador" },
  "own-tote": { url: "https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Womens-EverydayTote-Cuero-Large-110824-Front.jpg?v=1731435706", store: "Thursday Boot Company", page: "https://thursdayboots.com/products/womens-everyday-leather-tote-bag-cuero-large" },
  "shop-rust-overshirt": { url: "https://aeroluxuryworks.com/wp-content/uploads/2026/02/Mens-Rust-Corduroy-Overshirt-V22542-scaled.jpeg", store: "Aero Leather", page: "https://aeroluxuryworks.com/product/aero-heritage-corduroy-overshirt-burnt-rust/" },
  "shop-forest-knit": { url: "https://www.ledbury.com/cdn/shop/files/1S20A3-704-The-Forest-Ashton-Half-Zip1-thumb_1_optimized_500.webp?v=1763152666&width=1000", store: "Ledbury", page: "https://www.ledbury.com/products/the-forest-ashton-quarter-zip-sweater" },
  "shop-mustard-hoodie": { url: "https://www.merchology.com/cdn/shop/products/RF498-Mustard-HTF_1024x1024.jpg?v=1699669406", store: "Merchology", page: "https://www.merchology.com/products/rf498-american-apparel-mustard-hoodie" },
  "shop-cream-cable": { url: "https://fourobjects.com/cdn/shop/files/ARAN_SWEATER-FOUR-OBJECTS_copy_1800x1800.jpg?v=1796681575", store: "Four Objects", page: "https://fourobjects.com/products/aran-sweater" },
  "shop-pink-oxford": { url: "https://us.drakes.com/cdn/shop/files/DR2A4A22446-08990-1.jpg?v=1721744058&width=1000", store: "Drake's", page: "https://us.drakes.com/products/pink-pinpoint-oxford-cotton-cloth-button-down-shirt-1" },
  "shop-sage-tee": { url: "https://printnatural.com/cdn/shop/files/sage_2ca201ce-b117-4e7a-a6af-dc127a1ae039_2048x.jpg?v=1730488022", store: "Print Natural", page: "https://printnatural.com/products/los-angeles-apparel-garment-dye-tee-1801gd" },
  "shop-cobalt-tee": { url: "https://cdnp.sanmar.com/medias/sys_master/images/h22/h2d/28941536460830/1200W_5386_CobaltHt-0-ST360CobaltHtModelFront2/1200W-5386-CobaltHt-0-ST360CobaltHtModelFront2.jpg", store: "Sport-Tek", page: "https://www.sporttekusa.com/p/5386_CobaltHt" },
  "shop-linen-shirt": { url: "https://universalworks.com/cdn/shop/files/p32056-linen-cotton-shirting-ecru_3.jpg?v=1753712200&width=1000", store: "Universal Works", page: "https://universalworks.com/products/universal-works-travail-overshirt-in-ecru-linen-cotton-shirting" },
  "shop-lavender-knit": { url: "https://naoko-store.com/cdn/shop/files/NaokoTeneryfa05-2025__A7_0132.jpg?v=1760623201", store: "Naoko Studio", page: "https://naoko-store.com/products/lavender-blush-long-mohair-cardigan" },
  "shop-navy-polo": { url: "https://scdn.speedsize.com/2780c694-3419-4266-9652-d242439affeb/stateandliberty.com/cdn/shop/files/Navy-Polo-neck-original-edited-shopify_03b9eea0-7a01-4eb1-8911-eddb823d254f.jpg?v=1792594908&width=1000", store: "State and Liberty", page: "https://stateandliberty.com/products/long-sleeve-textured-knit-cashmere-polo-navy" },
  "shop-black-denim": { url: "https://dl1961.com/cdn/shop/files/1166932_RUSSELL_SLIM_STRAIGHT_SABLE_2048x.jpg?v=1775502450", store: "DL1961", page: "https://dl1961.com/products/russell-slim-straight-jeans-sable" },
  "shop-light-jeans": { url: "https://katinusa.com/cdn/shop/files/katin-fa26-denim-george-64-relaxed-light-indigo-ecom-flat-lay-01-front-v2.jpg?crop=center&height=1200&v=1787450765&width=1000", store: "Katin USA", page: "https://katinusa.com/products/george-64-relaxed" },
  "shop-grey-wool": { url: "https://cdn2.propercloth.com/pic_tccp/9cd34d34cfee0773fff84d93bb505d92_size6.jpg", store: "Proper Cloth", page: "https://propercloth.com/tailored-clothing/vbc-light-grey-wool-flannel-dress-pant-298112.html" },
  "shop-cord-trousers": { url: "https://huckberry.imgix.net/spree/products/799106/original/Huckberry_'25_Q3_Holiday_Lifestyle-235_-PDP-.jpg?auto=format%2C%20compress&crop=faces&fit=crop&cs=tinysrgb&trim=auto&ar=4%3A5&trim-color=ffffff&trim-md=5&ixlib=react-9.8.1", store: "Huckberry", page: "https://huckberry.com/store/flint-and-tinder/category/p/87074-corduroy-pant-straight" },
  "shop-track-pants": { url: "https://image.hm.com/assets/hm/99/7a/997ac29a4909d67c1cea471ab650261adf916784.jpg?imwidth=1000", store: "H&M", page: "https://www2.hm.com/en_us/productpage.1318762001.html" },
  "shop-khaki-shorts": { url: "https://mobileimages.lowes.com/productimages/c6a17f34-f49a-4972-aad1-1885b13bdce2/78110450.jpeg", store: "Lowe's", page: "https://www.lowes.com/pd/Free-Country-Taconic-Men-s-Khaki-Woven-9-in-Cargo-shorts-Size-40/5016683559" },
  "shop-navy-skirt": { url: "https://gabrielahearst.com/cdn/shop/files/3263036_DUGALD_SKIRT_NAVY.jpg?v=1759773716&width=800", store: "Gabriela Hearst", page: "https://gabrielahearst.com/products/dugald-pleated-skirt-electric-navy-aloe-linen" },
  "shop-black-slip": { url: "https://www.baacal.com/cdn/shop/files/underitalljerseyslipdressBlackL_2048x.jpg?v=1773680666", store: "Baacal", page: "https://www.baacal.com/products/under-it-all-slip-dress-black" },
  "shop-terracotta-dress": { url: "https://www.lininworld.com/cdn/shop/files/shahmai-terracotta-linen-dress-back_jpg.png?v=1789636310&width=1000", store: "LININ", page: "https://www.lininworld.com/products/shahmai-linen-dress" },
  "shop-olive-bomber": { url: "https://jack1t.com/cdn/shop/files/M111OUA11016G35_OBERONTECHBOMBER_DUSTYOLIVE-M.png?v=1789586957&width=1000", store: "JACK1T", page: "https://jack1t.com/en-us/products/mens-olive-bomber-jacket-oberon-tech-dusty-olive" },
  "shop-trench": { url: "https://saintandsofia.com/cdn/shop/files/marion-double-breasted-trench-beige-women-s-overcoats-saint-sofia-usa-1221694791.jpg?v=1771528088&width=1000", store: "Saint and Sofia", page: "https://saintandsofia.com/products/marion-double-breasted-trench-coat-beige" },
  "shop-leather-jacket": { url: "https://cdn.shopify.com/s/files/1/0419/1525/files/1024x1024-Men-Jacket-Moto-Black-073124-1.jpg?v=1744229826", store: "Thursday Boot Company", page: "https://thursdayboots.com/products/mens-motorcycle-jacket-black-leather" },
  "shop-navy-blazer": { url: "https://lucafaloni.com/_next/image?url=https%3A%2F%2Flucafaloni.centracdn.net%2Fclient%2Fdynamic%2Fimages%2F342_d96eceec81-layer-450-full.jpg&w=1080&q=85", store: "Luca Faloni", page: "https://lucafaloni.com/en/ca/shop/navy-blue-wool-travel-blazer" },
  "shop-red-puffer": { url: "https://coldcultureworldwide.com/cdn/shop/files/everyday-puffer-red-6588702.jpg?v=1764330731&width=1000", store: "Cold Culture", page: "https://coldcultureworldwide.com/products/everyday-puffer-red-1" },
  "shop-runners": { url: "https://www.millcityrunning.com/cdn/shop/files/1_1177538-GCTC_edce65ee-ca63-4320-b9f8-1ef47ca8ba95.png?v=1792973096&width=1000", store: "Mill City Running", page: "https://www.millcityrunning.com/collections/footwear" },
  "shop-chunky": { url: "https://chinasquad.com/cdn/shop/files/31ef5b322b9e66f44f71f628cc12d29e.jpg?v=1745748497&width=1000", store: "chinasquad", page: "https://chinasquad.com/products/off-white-chunky-casual-sneakers-1" },
  "shop-chelsea": { url: "https://nicksboots.com/cdn/shop/files/IMG_0397.jpg?v=1761756532&width=1000", store: "Nicks Boots", page: "https://nicksboots.com/products/chelsea-6-5-ee-ready-to-ship" },
  "shop-suede-loafers": { url: "https://shopavara.com/cdn/shop/files/Camel-Faux-Suede-Boat-Shoes-1405.webp?v=1779975016&width=1000", store: "Avara", page: "https://shopavara.com/products/camel-faux-suede-boat-shoes" },
  "shop-black-tote": { url: "https://www.victoriassecret.com/p/874x1165/png/zz/26/04/15/01/1128578654A2_OF_DET.jpg", store: "Victoria's Secret", page: "https://www.victoriassecret.com/us/pink/accessories-catalog/5000011250?choice=54A2&genericId=11285786" },
  "shop-camel-scarf": { url: "https://assets.loft.com/image/upload/t_fullpdp/v1787930456/LO/742721_7703", store: "Loft", page: "https://www.loft.com/accessories-shoes/wraps-scarves/catl000025/knit-triangle-scarf/742721.html" },
  "shop-navy-cap": { url: "https://flyingcross.com/cdn/shop/files/uniformsnapback_front.png?v=1737408063&width=1000", store: "Flying Cross", page: "https://flyingcross.com/products/uniform-snapback-hat" },
  "shop-forest-beanie": { url: "https://dw.cartersstorefront.com/dw/image/v2/AAMK_PRD/on/demandware.static/-/Sites-carters_master_catalog/default/dw86f1b44c/productimages/1W017210_1.jpg?sw=1200", store: "Carter's", page: "https://www.carters.com/p/baby-ribbed-beanie-dark-green/V_1W017210" },
  "shop-silk-blouse": { url: "https://scdn.speedsize.com/e5740c5a-e31c-4a4a-b4c6-f10b99aa94a9/lagence.com/cdn/shop/files/40223CLZ_TYLER_IVORY_FLAT.png?crop=region&crop_height=1988&crop_left=86&crop_top=86&crop_width=1000&v=1788560330&width=1000", store: "L'Agence", page: "https://lagence.com/products/tyler-silk-blouse-ivory" },
  "shop-puff-blouse": { url: "https://emilyshalant.com/cdn/shop/files/2025_07_25_EmilyShalant_17T-0284_LIGHTBLUE_0304_b1991872-51a5-4e2f-b341-9825ef35a579.jpg?v=1770754997&width=1000", store: "Emily Shalant", page: "https://emilyshalant.com/products/puff-sleeve-blouse-with-floral-medallion-buttons-light-blue" },
  "shop-camel-cardigan": { url: "https://calistarow.com/cdn/shop/files/chunky-knit-button-cardigan-women-camel-off.png?v=1796854893&width=1000", store: "CalistaRow", page: "https://calistarow.com/products/chunky-knit-button-cardigan-women-camel" },
  "shop-floral-midi": { url: "https://img.uisksa.com/uploader/025fb367f61d01885ebc549a224b4c29af509129.jpg?x-oss-process=image/resize,w_1000,m_mfit/format,webp", store: "Gloamrose", page: "https://gloamrose.com/products/white-based-pink-floral-print-midi-dress" },
  "shop-black-jumpsuit": { url: "https://www.lulus.com/images/product/xlarge/6856121_1080062.jpg?w=750&hdpi=1", store: "Lulus", page: "https://www.lulus.com/products/looking-for-love-black-ruffled-wide-leg-jumpsuit/1080062.html" },
  "shop-denim-skirt": { url: "https://www.inheritco.com/cdn/shop/files/bethany-dark-denim-a-line-skirt-ic-skirts-32578667610199.jpg?v=1769705180&width=1000", store: "Inherit Clothing", page: "https://www.inheritco.com/products/bethany-dark-wash-a-line-long-denim-skirt" },
  "shop-black-midi-skirt": { url: "https://rixolondon.com/cdn/shop/files/020.01070.422.00039_Crystal_Skirt_Solid_Black_4.jpg?v=1759320280&width=1000", store: "RIXO", page: "https://rixolondon.com/en-us/products/crystal-black" },
  "shop-black-heels": { url: "https://ninewest.com/cdn/shop/files/9eaaf2e4ab7309d17ff27a897a3b223d986a6a7d.jpg?v=1772749288&width=1000", store: "Nine West", page: "https://ninewest.com/products/fresh-pointy-toe-pumps-in-black-leather" },
  "shop-nude-heels": { url: "https://www.lulus.com/images/product/xlarge/11180781_2264796.jpg?w=750&hdpi=1", store: "Lulus", page: "https://www.lulus.com/products/signie-sand-square-toe-platform-ankle-strap-heels/2264796.html" },
  "shop-ballet-flats": { url: "https://assemblylabel.com/cdn/shop/files/Maeve-Leather-Ballet-Flat-Black-1_600x.jpg?v=1787102869", store: "Assembly Label", page: "https://assemblylabel.com/products/maeve-leather-ballet-flat-black" },
  "shop-tan-sandals": { url: "https://images.quince.com/1itfNxe9mHa8NcXOvnqozs/1002da0ab0745dc82dbe047bf0795a45/W--429-COG-110_EDITED.jpg?w=1000&q=60", store: "Quince", page: "https://www.quince.com/women/italian-leather-platform-slide-sandal?color=cognac" },
  "shop-brown-belt": { url: "https://www.billykirk.com/cdn/shop/products/ATP00879-Edit.jpg?v=1739394027&width=1000", store: "Billykirk", page: "https://www.billykirk.com/products/no-222-harness-buckle-belt-tan" },
};
