import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { saveLocalImage } from "@/lib/local-storage";
import { getCloudinary } from "@/lib/integrations";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }
    // Clientes não enviam imagens; limita o uso (e o custo) a fornecedores, fiscais e admins
    if (session.user.role === "CLIENT") {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { error: "Nenhum arquivo fornecido" },
        { status: 400 }
      );
    }

    // Validate file type
    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Apenas imagens são permitidas" },
        { status: 400 }
      );
    }

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Arquivo muito grande. Máximo: 5MB" },
        { status: 400 }
      );
    }

    // Sem Cloudinary: grava no disco do servidor (volume persistente) e serve por /api/uploads/<arquivo>
    const cloud = await getCloudinary();
    if (!cloud) {
      const name = await saveLocalImage(Buffer.from(await file.arrayBuffer()));
      if (!name) {
        return NextResponse.json({ error: "Formato inválido. Use JPG, PNG, WEBP ou GIF." }, { status: 400 });
      }
      return NextResponse.json({ url: `/api/uploads/${name}`, publicId: name });
    }

    // Upload to Cloudinary
    const uploadFormData = new FormData();
    uploadFormData.append("file", file);
    uploadFormData.append(
      "upload_preset",
      cloud.uploadPreset
    );
    uploadFormData.append("folder", "marketplace");

    const cloudName = cloud.cloudName;
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      {
        method: "POST",
        body: uploadFormData,
      }
    );

    if (!response.ok) {
      throw new Error("Erro ao fazer upload");
    }

    const data = await response.json();

    return NextResponse.json({
      url: data.secure_url,
      publicId: data.public_id,
    });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Erro ao fazer upload" },
      { status: 500 }
    );
  }
}
