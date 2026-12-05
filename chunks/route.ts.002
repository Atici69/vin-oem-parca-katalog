: 200 });
      }
      case "vehicle-parts": {
        if (!emshcloudConfigured()) return NextResponse.json({ ok: false, error: "emshcloud anahtarı tanımlanmamış." }, { status: 503 });
        if (!input.tip || !input.ktype) return NextResponse.json({ ok: false, error: "Araç tipi ve ktype gerekli." }, { status: 400 });
        const result = await getVehicleParts(input.tip, input.ktype, input.page ?? 1, 100);
        const rows = result.parcalar.map(part => toCatalogRow(part));
        return NextResponse.json({
          ok: true,
          operation: "vehicle-parts",
          provider: "emshcloud",
          estimatedCost: `${result.cost} kredi`,
          remainingRequests: result.remaining,
          data: {
            success: true,
            data: {
              total: result.toplam,
              page: result.sayfa,
              pages: result.sayfa_sayisi,
              per_page: result.limit,
              results: rows,
            },
          },
        }, { status: 200 });
      }
      case "fitment":
        if (!input.art_id) return NextResponse.json({ ok: false, error: "Uyumluluk sorgusu için art_id gerekli." }, { status: 400 });
        path = `/aftermarket/articles/${input.art_id}/vehicles?page=${input.page}&per_page=100&lang=en`; cost = "2 tokens"; break;
      case "article-detail":
        if (!input.art_id) return NextResponse.json({ ok: false, error: "Parça detayı için art_id gerekli." }, { status: 400 });
        path = `/aftermarket/articles/${input.art_id}?lang=en`; cost = "2 tokens"; break;
      case "vag-vin":
        if (!input.vin) return NextResponse.json({ ok: false, error: "17 karakterli VIN gerekli." }, { status: 400 });
        path = `/vag/vin/${encodeURIComponent(input.vin)}`; cost = "50 tokens"; break;
      case "toyota-vin":
        if (!input.vin) return NextResponse.json({ ok: false, error: "17 karakterli VIN gerekli." }, { status: 400 });
        path = `/toyota/vin/${encodeURIComponent(input.vin)}`; cost = "50 tokens"; break;
    }
    const data = await catalogRequest(path);
    return NextResponse.json({ ok: true, operation: input.op, estimatedCost: cost, provider: "plan.parts", data });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ ok: false, error: error.issues[0]?.message ?? "Geçersiz sorgu." }, { status: 400 });
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Katalog sorgusu başarısız." }, { status: 502 });
  }
}
