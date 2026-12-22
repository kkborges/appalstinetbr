import type { PrismaClient } from "@prisma/client";

/**
 * Taxonomia de categorias e subcategorias (versão 2).
 *
 * Base: estrutura da CNAE 2.3 (IBGE/CONCLA: seção G comércio, I alimentação, P educação, Q saúde, S outros serviços),
 * reagrupada pela forma como o consumidor procura (como em iFood e Google Meu Negócio).
 * Regras: cada subcategoria existe em UMA categoria só (nome e slug únicos no sistema inteiro). Quando um negócio
 * faz sentido em mais de uma área, ele escolhe mais de uma CATEGORIA no cadastro (um fornecedor pode ter várias).
 */
export const TAXONOMY_VERSION = 2;

interface Sub { name: string; slug: string }
interface Cat { name: string; slug: string; icon: string; description: string; subs: Sub[] }

const s = (name: string, slug: string): Sub => ({ name, slug });

export const taxonomy: Cat[] = [
  {
    name: "Alimentação", slug: "alimentacao", icon: "🍽️", description: "Restaurantes, lanchonetes, padarias, cafés e comida pronta",
    subs: [
      s("Restaurantes", "restaurantes"), s("Lanchonetes", "lanchonetes"), s("Pizzarias", "pizzarias"), s("Hamburguerias", "hamburguerias"),
      s("Padarias e confeitarias", "padarias"), s("Cafeterias", "cafeterias"), s("Sorveterias e açaí", "sorveterias-e-acai"),
      s("Bares e petiscarias", "bares"), s("Marmitas e comida caseira", "marmitas"), s("Bolos e doces sob encomenda", "bolos-e-doces"),
    ],
  },
  {
    name: "Mercados e Abastecimento", slug: "mercados", icon: "🛒", description: "Supermercados, hortifrúti, açougues, bebidas, água e gás",
    subs: [
      s("Supermercados e minimercados", "supermercados"), s("Hortifrúti", "hortifruti"), s("Açougues e peixarias", "acougues"),
      s("Empórios e produtos naturais", "emporios"), s("Adegas e distribuidoras de bebidas", "adegas"), s("Água e gás", "agua-e-gas"),
    ],
  },
  {
    name: "Saúde e Bem-estar", slug: "saude-bem-estar", icon: "🩺", description: "Clínicas, dentistas, terapias, farmácias e óticas",
    subs: [
      s("Clínicas e consultórios médicos", "clinicas"), s("Dentistas e clínicas odontológicas", "dentistas"), s("Psicologia e terapias", "psicologia"),
      s("Fisioterapia e reabilitação", "fisioterapia"), s("Nutrição", "nutricao"), s("Laboratórios e exames", "laboratorios"),
      s("Farmácias e drogarias", "farmacias"), s("Óticas", "oticas"),
    ],
  },
  {
    name: "Beleza e Estética", slug: "beleza", icon: "💇", description: "Salões, barbearias, estética, spas e cosméticos",
    subs: [
      s("Salões de beleza e cabeleireiros", "saloes"), s("Barbearias", "barbearias"), s("Manicure e pedicure", "manicures"),
      s("Estética e depilação", "estetica"), s("Sobrancelhas e cílios", "sobrancelhas-e-cilios"), s("Spas e massagem", "spas-e-massagem"),
      s("Tatuagem e piercing", "tatuagem"), s("Perfumarias e cosméticos", "cosmeticos"),
    ],
  },
  {
    name: "Casa, Construção e Reparos", slug: "casa-construcao", icon: "🏠", description: "Materiais, reformas, reparos e serviços para a casa",
    subs: [
      s("Materiais de construção", "materiais-de-construcao"), s("Ferragens e tintas", "ferragens-e-tintas"), s("Móveis e decoração", "moveis-e-decoracao"),
      s("Pedreiros e reformas", "pedreiros-e-reformas"), s("Eletricistas", "eletricistas"), s("Encanadores", "encanadores"), s("Pintores", "pintores"),
      s("Marcenaria e móveis planejados", "marcenaria"), s("Vidraçaria e serralheria", "vidracaria-e-serralheria"), s("Ar-condicionado e refrigeração", "ar-condicionado"),
      s("Jardinagem e paisagismo", "jardinagem"), s("Dedetização e controle de pragas", "dedetizacao"), s("Chaveiros", "chaveiros"),
      s("Montadores de móveis", "montadores"), s("Reparos e manutenção em geral", "reparos-gerais"),
    ],
  },
  {
    name: "Serviços Domésticos", slug: "servicos-domesticos", icon: "🧹", description: "Limpeza, lavanderia e cuidados em casa",
    subs: [
      s("Diaristas e faxina", "diaristas"), s("Limpeza especializada e pós-obra", "limpeza-especializada"), s("Lavanderias e tinturarias", "lavanderias"),
      s("Passadeiras", "passadeiras"), s("Cuidadores de idosos", "cuidadores"), s("Babás", "babas"),
    ],
  },
  {
    name: "Automotivo", slug: "automotivo", icon: "🚗", description: "Oficinas, peças, lava-jato, pneus e motos",
    subs: [
      s("Oficinas mecânicas", "oficinas"), s("Auto elétrica", "auto-eletrica"), s("Funilaria e pintura", "funilaria"), s("Borracharias e pneus", "pneus"),
      s("Lava-jato e estética automotiva", "lava-jato"), s("Autopeças e acessórios", "autopecas"), s("Oficinas e peças de motos", "motos"),
      s("Guincho e socorro", "guincho"), s("Venda de veículos", "veiculos"),
    ],
  },
  {
    name: "Pet", slug: "pet", icon: "🐾", description: "Pet shops, banho e tosa, veterinários e rações",
    subs: [
      s("Pet shops e rações", "pet-shops"), s("Banho e tosa", "banho-e-tosa"), s("Veterinários", "veterinarios"),
      s("Hospedagem e creche pet", "hospedagem-pet"), s("Adestramento", "adestramento"), s("Passeadores de cães", "passeadores"),
    ],
  },
  {
    name: "Moda e Acessórios", slug: "moda", icon: "👗", description: "Roupas, calçados, bolsas, joias e ateliês",
    subs: [
      s("Lojas de roupas", "roupas"), s("Roupas infantis", "roupas-infantis"), s("Calçados", "calcados"), s("Bolsas e acessórios", "bolsas-e-acessorios"),
      s("Joalherias e bijuterias", "joias-e-bijuterias"), s("Brechós", "brechos"), s("Costura e ajustes", "costura"),
    ],
  },
  {
    name: "Tecnologia e Eletrônicos", slug: "tecnologia", icon: "📱", description: "Celulares, informática, eletrônicos e assistência técnica",
    subs: [
      s("Celulares e acessórios", "celulares"), s("Informática e computadores", "informatica"), s("Eletrodomésticos e eletrônicos", "eletronicos"),
      s("Assistência técnica de celulares", "assistencia-celulares"), s("Assistência técnica de informática", "assistencia-informatica"),
      s("Assistência técnica de eletrodomésticos", "assistencia-eletrodomesticos"), s("Segurança eletrônica e câmeras", "seguranca-eletronica"),
    ],
  },
  {
    name: "Educação", slug: "educacao", icon: "📚", description: "Escolas, cursos, idiomas, reforço e autoescolas",
    subs: [
      s("Creches e educação infantil", "creches"), s("Escolas", "escolas"), s("Aulas particulares e reforço escolar", "reforco-escolar"),
      s("Idiomas", "idiomas"), s("Cursos profissionalizantes", "cursos"), s("Música e artes", "musica-e-artes"),
      s("Autoescolas", "autoescolas"), s("Faculdades e ensino superior", "ensino-superior"),
    ],
  },
  {
    name: "Esporte e Lazer", slug: "esporte-lazer", icon: "🏋️", description: "Academias, esportes, lazer e artigos esportivos",
    subs: [
      s("Academias", "academias"), s("Pilates e yoga", "pilates-e-yoga"), s("Escolinhas e aulas de esportes", "escolinhas-de-esportes"),
      s("Quadras e campos", "quadras"), s("Artigos esportivos", "artigos-esportivos"), s("Bicicletarias", "bicicletarias"),
      s("Recreação e diversão infantil", "diversao-infantil"),
    ],
  },
  {
    name: "Eventos e Festas", slug: "eventos", icon: "🎉", description: "Buffets, decoração, fotografia, som e espaços para festas",
    subs: [
      s("Buffets e serviços de festa", "buffets"), s("Espaços e salões de festa", "saloes-de-festa"), s("Decoração de festas", "decoracao-de-festas"),
      s("Fotografia e filmagem", "fotografia"), s("DJs, som e música ao vivo", "som-e-musica"), s("Aluguel de brinquedos e mobiliário", "aluguel-para-festas"),
      s("Animação infantil", "animacao"),
    ],
  },
  {
    name: "Transporte e Entregas", slug: "transporte", icon: "🚚", description: "Fretes, mudanças, entregas e transporte",
    subs: [
      s("Mudanças e fretes", "mudancas-e-fretes"), s("Entregas e motoboys", "motoboys"), s("Transporte escolar", "transporte-escolar"),
      s("Táxi e motorista particular", "taxi-e-motorista"),
    ],
  },
  {
    name: "Serviços Profissionais", slug: "servicos-profissionais", icon: "💼", description: "Contabilidade, advocacia, imóveis, design e gráficas",
    subs: [
      s("Contabilidade", "contabilidade"), s("Advocacia", "advocacia"), s("Imobiliárias e corretores", "imobiliarias"),
      s("Despachantes", "despachantes"), s("Arquitetura e engenharia", "arquitetura-e-engenharia"), s("Design gráfico e marketing", "design-e-marketing"),
      s("Gráficas e copiadoras", "graficas"),
    ],
  },
  {
    name: "Presentes, Papelaria e Variedades", slug: "presentes-papelaria", icon: "🎁", description: "Papelarias, livrarias, brinquedos, flores e presentes",
    subs: [
      s("Papelarias", "papelarias"), s("Livrarias", "livrarias"), s("Brinquedos", "brinquedos"), s("Floriculturas", "floriculturas"),
      s("Presentes e lembrancinhas", "presentes"), s("Armarinhos e artesanato", "armarinhos"), s("Lojas de variedades", "variedades"),
    ],
  },
];

/** Cadastro antigo (versão 1) → lugar novo: [categoria antiga, subcategoria antiga] → [categoria nova, subcategoria nova]. */
const LEGACY_SUBS: Record<string, [string, string]> = {
  "alimentacao/restaurantes": ["alimentacao", "restaurantes"],
  "alimentacao/lanchonetes": ["alimentacao", "lanchonetes"],
  "alimentacao/padarias": ["alimentacao", "padarias"],
  "alimentacao/cafeterias": ["alimentacao", "cafeterias"],
  "servicos/manutencao": ["casa-construcao", "reparos-gerais"],
  "servicos/limpeza": ["servicos-domesticos", "diaristas"],
  "servicos/beleza": ["beleza", "saloes"],
  "servicos/saude": ["saude-bem-estar", "clinicas"],
  "comercio/supermercados": ["mercados", "supermercados"],
  "comercio/farmacias": ["saude-bem-estar", "farmacias"],
  "comercio/pet-shops": ["pet", "pet-shops"],
  "comercio/eletronicos": ["tecnologia", "eletronicos"],
  "educacao/escolas": ["educacao", "escolas"],
  "educacao/cursos": ["educacao", "cursos"],
  "educacao/idiomas": ["educacao", "idiomas"],
  "saude-bem-estar/clinicas": ["saude-bem-estar", "clinicas"],
  "saude-bem-estar/academias": ["esporte-lazer", "academias"],
  "saude-bem-estar/estetica": ["beleza", "estetica"],
};
const LEGACY_CATS = ["servicos", "comercio"]; // categorias da versão 1 que deixam de existir

const KEY = "taxonomy_version";

/**
 * Aplica a taxonomia. Roda uma vez por versão (marca em system_settings) e nunca apaga o que está em uso:
 * produtos e fornecedores ligados a itens antigos são movidos para o item novo equivalente.
 * Categorias/subcategorias criadas à mão pelo administrador (fora das listas acima) não são tocadas.
 */
export async function syncTaxonomy(prisma: PrismaClient): Promise<{ applied: boolean; kept: string[] }> {
  const cur = await prisma.systemSetting.findUnique({ where: { key: KEY } });
  if (cur && Number(cur.value) >= TAXONOMY_VERSION) return { applied: false, kept: [] };

  // 1) garante as categorias novas (reaproveita as que já existem pelo slug, atualizando nome/ícone/ordem)
  const catId = new Map<string, string>();
  for (const [i, c] of taxonomy.entries()) {
    const byName = await prisma.category.findFirst({ where: { name: c.name, NOT: { slug: c.slug } } });
    if (byName) throw new Error(`Taxonomia: o nome "${c.name}" já existe com outro slug (${byName.slug}). Resolva antes.`);
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, icon: c.icon, description: c.description, order: i + 1 },
      create: { name: c.name, slug: c.slug, icon: c.icon, description: c.description, order: i + 1 },
    });
    catId.set(c.slug, row.id);
  }
  // 2) subcategorias novas (upsert por categoria+slug)
  const subId = new Map<string, string>();
  for (const c of taxonomy) {
    for (const [j, sub] of c.subs.entries()) {
      const row = await prisma.subcategory.upsert({
        where: { categoryId_slug: { categoryId: catId.get(c.slug)!, slug: sub.slug } },
        update: { name: sub.name, order: j + 1 },
        create: { categoryId: catId.get(c.slug)!, name: sub.name, slug: sub.slug, order: j + 1 },
      });
      subId.set(`${c.slug}/${sub.slug}`, row.id);
    }
  }
  // 3) move o que estava ligado aos itens antigos
  const oldCats = await prisma.category.findMany({ where: { slug: { in: ["alimentacao", "servicos", "comercio", "educacao", "saude-bem-estar"] } }, include: { subcategories: true } });
  for (const oc of oldCats) {
    for (const os of oc.subcategories) {
      const target = LEGACY_SUBS[`${oc.slug}/${os.slug}`];
      if (!target) continue;
      const newSub = subId.get(`${target[0]}/${target[1]}`);
      const newCat = catId.get(target[0]);
      if (!newSub || !newCat || newSub === os.id) continue;
      await prisma.product.updateMany({ where: { subcategoryId: os.id }, data: { subcategoryId: newSub, categoryId: newCat } });
      const left = await prisma.product.count({ where: { subcategoryId: os.id } });
      if (left === 0) await prisma.subcategory.delete({ where: { id: os.id } });
    }
  }
  // fornecedores ligados às categorias antigas que deixam de existir: passam para as categorias dos produtos já movidos
  const kept: string[] = [];
  for (const slug of LEGACY_CATS) {
    const oc = await prisma.category.findUnique({ where: { slug } });
    if (!oc) continue;
    const links = await prisma.providerCategory.findMany({ where: { categoryId: oc.id } });
    for (const l of links) {
      const cats = await prisma.product.findMany({ where: { providerId: l.providerId }, select: { categoryId: true }, distinct: ["categoryId"] });
      for (const pc of cats) {
        if (pc.categoryId === oc.id) continue;
        await prisma.providerCategory.upsert({
          where: { providerId_categoryId: { providerId: l.providerId, categoryId: pc.categoryId } },
          update: {},
          create: { providerId: l.providerId, categoryId: pc.categoryId },
        });
      }
    }
    const stillProducts = await prisma.product.count({ where: { categoryId: oc.id } });
    const remainingSubs = await prisma.subcategory.count({ where: { categoryId: oc.id } });
    const onlyOwnLink = async () => {
      // só apaga se nenhum fornecedor ficaria sem categoria alguma
      const rows = await prisma.providerCategory.findMany({ where: { categoryId: oc.id }, select: { providerId: true } });
      for (const r of rows) {
        const n = await prisma.providerCategory.count({ where: { providerId: r.providerId, NOT: { categoryId: oc.id } } });
        if (n === 0) return false;
      }
      return true;
    };
    if (stillProducts === 0 && remainingSubs === 0 && (await onlyOwnLink())) await prisma.category.delete({ where: { id: oc.id } });
    else kept.push(slug);
  }
  await prisma.systemSetting.upsert({ where: { key: KEY }, update: { value: TAXONOMY_VERSION }, create: { key: KEY, value: TAXONOMY_VERSION } });
  return { applied: true, kept };
}
