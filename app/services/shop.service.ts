import db from "../db.server";

export async function ensureShopRecord(domain: string, accessToken = "") {
  const shop = await db.shop.upsert({
    where: { domain },
    create: {
      domain,
      accessToken,
      plan: "free",
    },
    update: {
      ...(accessToken ? { accessToken } : {}),
      uninstalledAt: null,
    },
  });

  await db.widgetSettings.upsert({
    where: { shopId: shop.id },
    create: {
      shopId: shop.id,
    },
    update: {},
  });

  return shop;
}

export async function getShopDashboardContext(domain: string) {
  await ensureShopRecord(domain);

  const shop = await db.shop.findUniqueOrThrow({
    where: { domain },
    include: {
      connection: true,
      settings: true,
      syncLogs: {
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      reviews: {
        orderBy: [{ isPinned: "desc" }, { publishTime: "desc" }],
      },
    },
  });

  return shop;
}
