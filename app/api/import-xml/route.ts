import { NextRequest, NextResponse } from 'next/server';
import { importMSProjectTemplate } from '../../lib/import-template';

export async function POST(request: NextRequest) {
  try {
    const { xlsxContent, turbineModel, revisionType } = await request.json();

    if (!xlsxContent || !turbineModel || !revisionType) {
      return NextResponse.json(
        {
          message:
            'Champs obligatoires manquants (xmlContent, turbineModel ou revisionType).',
        },
        { status: 400 }
      );
    }

    const result = await importMSProjectTemplate(
      xlsxContent,
      turbineModel,
      revisionType
    );

    if (result.success) {
      return NextResponse.json(
        {
          message: 'Modèle traité et injecté avec succès !',
          id: result.projectId,
        },
        { status: 200 }
      );
    } else {
      // MODIFICATION ICI : On renvoie l'erreur détaillée retournée par Supabase
      return NextResponse.json(
        {
          message: `Erreur base de données : ${
            result.error || 'Détails indisponibles'
          }`,
        },
        { status: 500 }
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      { message: "Erreur interne du serveur de l'API", error: error.message },
      { status: 500 }
    );
  }
}
