/**
 * Fixtures representativos de portapapeles para la Matriz de Pruebas de la Fase 3B:
 * - Microsoft Word (12 escenarios)
 * - Google Docs (6 escenarios)
 * - Texto plano (6 escenarios)
 * - HTML externo (6 escenarios)
 */

export const WORD_CLIPBOARD_FIXTURES = {
  /** 1. Párrafos normales con estilos de Word, bloques <style>, <xml> y <o:p> */
  normalParagraphs: `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
      <meta name="ProgId" content="Word.Document">
      <xml><w:WordDocument><w:View>Normal</w:View></w:WordDocument></xml>
      <style>
        p.MsoNormal, li.MsoNormal, div.MsoNormal {
          mso-style-unhide:no;
          margin:0cm;
          font-size:11.0pt;
          font-family:"Calibri",sans-serif;
        }
      </style>
    </head>
    <body>
      <!--StartFragment-->
      <p class="MsoNormal" style="margin-bottom:8.0pt;line-height:107%;mso-pagination:widow-orphan">
        <span lang="ES-BO" style="font-size:11.0pt;font-family:&quot;Calibri&quot;,sans-serif;mso-fareast-font-family:Calibri">
          Primer párrafo institucional redactado en Microsoft Word.<o:p></o:p>
        </span>
      </p>
      <p class="MsoNormal"><o:p>&nbsp;</o:p></p>
      <p class="MsoNormal" style="margin-bottom:8.0pt;line-height:107%">
        <span lang="ES-BO" style="font-size:11.0pt;font-family:&quot;Calibri&quot;,sans-serif">
          Segundo párrafo con separación limpia y sin basura de plantilla.<o:p></o:p>
        </span>
      </p>
      <!--EndFragment-->
    </body>
    </html>
  `,

  /** 2. Lista simple con viñetas (MsoListParagraph + Symbol bullet) */
  bulletListSimple: `
    <p class="MsoListParagraphCxSpFirst" style="text-indent:-18.0pt;mso-list:l0 level1 lfo1">
      <span style="font-family:Symbol;mso-fareast-font-family:Symbol;mso-bidi-font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span lang="ES">Convocatoria oficial de clubes afiliados<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpMiddle" style="text-indent:-18.0pt;mso-list:l0 level1 lfo1">
      <span style="font-family:Symbol;mso-fareast-font-family:Symbol;mso-bidi-font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span lang="ES">Inscripción de categorías formativas<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpLast" style="text-indent:-18.0pt;mso-list:l0 level1 lfo1">
      <span style="font-family:Symbol;mso-fareast-font-family:Symbol;mso-bidi-font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span lang="ES">Publicación del calendario departamental<o:p></o:p></span>
    </p>
  `,

  /** 3. Lista numerada de Word */
  numberedListSimple: `
    <p class="MsoListParagraphCxSpFirst" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l1 level1 lfo2">
      <span style="mso-list:Ignore">1.<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Presentar certificado médico vigente<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpMiddle" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l1 level1 lfo2">
      <span style="mso-list:Ignore">2.<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Adjuntar documento de identidad<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpLast" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l1 level1 lfo2">
      <span style="mso-list:Ignore">3.<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Confirmar registro en secretaría general<o:p></o:p></span>
    </p>
  `,

  /** 4. Lista con dos niveles de anidamiento (level1 viñeta sólida + level2 viñeta circular 'o') */
  nestedListTwoLevels: `
    <p class="MsoListParagraphCxSpFirst" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l2 level1 lfo3">
      <span style="font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Disciplina de Natación<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpMiddle" style="margin-left:72.0pt;text-indent:-18.0pt;mso-list:l2 level2 lfo3">
      <span style="font-family:&quot;Courier New&quot;;mso-list:Ignore">o<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;</span></span>
      <span>Estilo libre 50 metros<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpMiddle" style="margin-left:72.0pt;text-indent:-18.0pt;mso-list:l2 level2 lfo3">
      <span style="font-family:&quot;Courier New&quot;;mso-list:Ignore">o<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;</span></span>
      <span>Estilo mariposa 100 metros<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpLast" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l2 level1 lfo3">
      <span style="font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Disciplina de Baloncesto<o:p></o:p></span>
    </p>
  `,

  /** 5. Lista con tres niveles (level1 numérico -> level2 alfabético -> level3 romano) */
  nestedListThreeLevels: `
    <p class="MsoListParagraphCxSpFirst" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l3 level1 lfo4">
      <span style="mso-list:Ignore">1.<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Fase Clasificatoria<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpMiddle" style="margin-left:72.0pt;text-indent:-18.0pt;mso-list:l3 level2 lfo4">
      <span style="mso-list:Ignore">a.<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Serie A Juvenil<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpMiddle" style="margin-left:108.0pt;text-indent:-18.0pt;mso-list:l3 level3 lfo4">
      <span style="mso-list:Ignore">i.<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Turno mañana<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpLast" style="margin-left:108.0pt;text-indent:-18.0pt;mso-list:l3 level3 lfo4">
      <span style="mso-list:Ignore">ii.<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
      <span>Turno tarde<o:p></o:p></span>
    </p>
  `,

  /** 6. Lista con marcadores dentro de comentarios condicionales <!--[if !supportLists]--> */
  conditionalCommentList: `
    <p class="MsoListParagraphCxSpFirst" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l4 level1 lfo5">
      <!--[if !supportLists]--><span style="font-family:Symbol;mso-list:Ignore">•<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span><!--[endif]-->
      <span>Requisito con comentario condicional estándar<o:p></o:p></span>
    </p>
    <p class="MsoListParagraphCxSpLast" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l4 level1 lfo5">
      <!--[if !supportLists]><span>• </span><![endif]-->
      <span>Requisito con comentario condicional compacto<o:p></o:p></span>
    </p>
  `,

  /** 7. Texto con negritas, cursivas y subrayados (etiquetas y spans con estilos) */
  inlineFormatting: `
    <p class="MsoNormal">
      <span>Comunicado con </span>
      <b><span style="font-family:&quot;Calibri&quot;,sans-serif">negrita clásica</span></b>
      <span>, </span>
      <i><span>cursiva editorial</span></i>
      <span>, </span>
      <u><span>subrayado oficial</span></u>
      <span> y </span>
      <span style="font-weight:bold;font-style:italic;text-decoration:underline">combinación triple en span</span>
      <span>.<o:p></o:p></span>
    </p>
  `,

  /** 8. Texto centrado y justificado */
  alignedParagraphs: `
    <p class="MsoNormal" align="center" style="text-align:center">
      <b><span>RESOLUCIÓN DE DIRECTORIO N° 045/2026</span></b><o:p></o:p>
    </p>
    <p class="MsoNormal" style="text-align:justify;text-justify:inter-ideograph">
      <span>El Directorio del Club Atlético Nacional dispone la apertura oficial de la temporada deportiva con participación de todas las escuelas.<o:p></o:p></span>
    </p>
  `,

  /** 9. Texto con sangría de primera línea (NO debe convertirse en lista) */
  firstLineIndentParagraph: `
    <p class="MsoNormal" style="margin-left:18.0pt;text-indent:35.4pt;line-height:150%">
      <span>Este párrafo tiene sangría de primera línea y margen izquierdo en Word, pero no es una lista y debe mantenerse como un párrafo normal.<o:p></o:p></span>
    </p>
  `,

  /** 10. Contenido con múltiples &nbsp; y NBSP tipográfico entre número y unidad */
  multipleNbspAndUnits: `
    <p class="MsoNormal">
      <span>Competencia de 100&nbsp;m planos con&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;espaciado artificial y un descuento del 25&nbsp;% para socios.<o:p></o:p></span>
    </p>
  `,

  /** 11. Contenido con tabulaciones (mso-tab-count y \t) */
  tabCountContent: `
    <p class="MsoNormal">
      <span>Categoría Juvenil</span>
      <span style="mso-tab-count:2">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
      <span>Horario:\t08:30 a 10:30<o:p></o:p></span>
    </p>
  `,

  /** 12. Párrafos consecutivos con estilos diferentes (MsoHeading2, MsoNormal, MsoQuote) */
  mixedConsecutiveStyles: `
    <p class="MsoHeading2" style="mso-outline-level:2">
      <span>Cronograma de Actividades<o:p></o:p></span>
    </p>
    <p class="MsoNormal">
      <span>Las actividades iniciarán el primer lunes del mes.<o:p></o:p></span>
    </p>
    <p class="MsoQuote">
      <span>La formación deportiva integral es nuestra prioridad institucional.<o:p></o:p></span>
    </p>
  `,
};

export const GOOGLE_DOCS_CLIPBOARD_FIXTURES = {
  /** 1. Wrapper docs-internal-guid con font-weight:normal envolviendo párrafos */
  guidWrapperBasic: `
    <meta charset="utf-8">
    <b style="font-weight:normal;" id="docs-internal-guid-9a8b7c6d-1234-5678-90ab-cdef12345678">
      <p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;">
        <span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-weight:400;font-style:normal;text-decoration:none;">
          Noticia redactada en Google Docs sin negrita accidental.
        </span>
      </p>
    </b>
  `,

  /** 2. Negrita real dentro de wrapper con font-weight:normal */
  boldInsideNormalWrapper: `
    <b style="font-weight:normal;" id="docs-internal-guid-11223344-5566-7788-99aa-bbccddeeff00">
      <p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;">
        <span style="font-size:11pt;font-family:Arial,sans-serif;font-weight:400;">Texto introductorio con </span>
        <span style="font-size:11pt;font-family:Arial,sans-serif;font-weight:700;">énfasis en negrita real</span>
        <span style="font-size:11pt;font-family:Arial,sans-serif;font-weight:400;"> dentro del mismo párrafo.</span>
      </p>
    </b>
  `,

  /** 3. Cursiva y subrayado en Google Docs mediante spans */
  italicAndUnderline: `
    <b style="font-weight:normal;" id="docs-internal-guid-22334455">
      <p dir="ltr">
        <span style="font-style:italic;font-weight:400;">Término en cursiva</span>
        <span style="font-weight:400;"> y </span>
        <span style="text-decoration:underline;font-weight:400;">cláusula subrayada</span>
        <span style="font-style:italic;text-decoration:underline;font-weight:700;"> más formato combinado</span>
      </p>
    </b>
  `,

  /** 4. Enlaces de Google Docs (con span interno #1155cc y underline automático) */
  links: `
    <b style="font-weight:normal;" id="docs-internal-guid-33445566">
      <p dir="ltr">
        <span>Consulte el reglamento en </span>
        <a href="https://can.org.bo/reglamento" target="_blank" style="text-decoration:none;">
          <span style="font-size:11pt;font-family:Arial,sans-serif;color:#1155cc;font-weight:400;text-decoration:underline;">Portal Oficial CAN</span>
        </a>
        <span> para más información.</span>
      </p>
    </b>
  `,

  /** 5. Listas de Google Docs (con <p role="presentation"> dentro de <li> y sublista hermana) */
  lists: `
    <b style="font-weight:normal;" id="docs-internal-guid-44556677">
      <ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">
        <li dir="ltr" style="list-style-type:disc;font-size:11pt;font-family:Arial,sans-serif;">
          <p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;" role="presentation">
            <span style="font-size:11pt;font-weight:400;">Primer punto de Google Docs</span>
          </p>
        </li>
        <ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">
          <li dir="ltr" style="list-style-type:circle;">
            <p dir="ltr" role="presentation"><span>Subpunto anidado en Google Docs</span></p>
          </li>
        </ul>
        <li dir="ltr" style="list-style-type:disc;">
          <p dir="ltr" role="presentation"><span>Segundo punto principal</span></p>
        </li>
      </ul>
    </b>
  `,

  /** 6. Párrafos con alineación en Google Docs */
  alignedParagraphs: `
    <b style="font-weight:normal;" id="docs-internal-guid-55667788">
      <p dir="ltr" style="line-height:1.38;text-align:center;margin-top:0pt;margin-bottom:0pt;">
        <span style="font-weight:700;">COMUNICADO OFICIAL</span>
      </p>
      <p dir="ltr" style="line-height:1.38;text-align:justify;margin-top:0pt;margin-bottom:0pt;">
        <span style="font-weight:400;">Contenido justificado exportado desde Google Docs.</span>
      </p>
    </b>
  `,
};

export const PLAIN_TEXT_CLIPBOARD_FIXTURES = {
  /** 1. Una línea */
  singleLine: "Comunicado breve de una sola línea sin saltos.",

  /** 2. Varias líneas con saltos simples (hardBreak) */
  singleLineBreaks:
    "Club Atlético Nacional\nSecretaría General\nOruro - Bolivia",

  /** 3. Varios párrafos con saltos dobles */
  doubleLineBreaks:
    "Primer párrafo del comunicado oficial.\n\nSegundo párrafo con detalles del torneo.\n\nTercer párrafo de cierre.",

  /** 4. Múltiples líneas vacías consecutivas */
  multipleEmptyLines:
    "Encabezado en texto plano.\n\n\n\n\nPárrafo posterior tras múltiples líneas en blanco.\n   \n\t\n   \nÚltimo párrafo.",

  /** 5. Espacios y caracteres Unicode */
  unicodeAndSpaces:
    "Campeonato «Integración Andina 2026» — Categorías: Niños, Jóvenes y Sénior (100 % confirmado — Pingüino / Ñandú).",

  /** 6. Texto largo con combinación de párrafos y saltos simples */
  longEditorialText: [
    " El Club Atlético Nacional informa a todos sus socios y deportistas que a partir del lunes 24 de noviembre se habilitarán las inscripciones para los cursos de verano en todas las disciplinas formativas.",
    "Horarios de atención:\nLunes a viernes: 08:30 a 18:30\nSábados: 09:00 a 12:30",
    "Para completar el registro, los interesados deberán apersonarse por las oficinas administrativas con su carnet de socio vigente y el comprobante de aporte mensual al día.",
  ].join("\n\n"),
};

export const EXTERNAL_HTML_CLIPBOARD_FIXTURES = {
  /** 1. Listas estándar con clases y estilos externos */
  standardLists: `
    <ul class="wp-block-list custom-list" style="color:#333;font-size:16px;">
      <li class="list-item" style="margin-bottom:10px;">Elemento externo <strong>uno</strong></li>
      <li class="list-item">Elemento externo <em>dos</em></li>
    </ul>
  `,

  /** 2. Encabezados con atributos y clases externas */
  headings: `
    <h2 class="entry-title font-bold" id="titulo-seccion" style="font-family:Roboto;color:#111;text-align:center;">
      Resultados del Torneo Nacional
    </h2>
    <h3 class="subtitle" style="color:#555;">Categoría Mayores</h3>
  `,

  /** 3. Citas */
  blockquote: `
    <blockquote class="pullquote" cite="https://ejemplo.org" style="border-left:3px solid red;padding:12px;">
      <p style="font-size:18px;color:#444;">El trabajo en equipo construye grandes victorias institucionales.</p>
    </blockquote>
  `,

  /** 4. Enlaces (incluyendo limpieza de atributos peligrosos y preservación de enlaces válidos) */
  links: `
    <p>
      Visita <a href="https://can.org.bo/noticias" target="_blank" onclick="alert(1)" class="ext-link" style="color:blue;">Noticias CAN</a>
      o evita <a href="javascript:alert('xss')">enlace malicioso</a>.
    </p>
  `,

  /** 5. Párrafos con estilos innecesarios */
  noisyStyledParagraphs: `
    <p style="font-family:'Times New Roman',serif;font-size:14pt;color:#222222;background-color:#ffffff;margin:12px 0;padding:4px;">
      Texto copiado de un portal externo con <span style="color:#ff0000;background:yellow;font-weight:bold;">palabras destacadas</span> y <del>texto corregido</del>.
    </p>
  `,

  /** 6. HTML con wrappers redundantes (<section>, <article>, <div>, <span>) */
  redundantWrappers: `
    <section class="article-body">
      <article data-post-id="99">
        <div class="content-wrapper">
          <div class="inner-box">
            <p><span><span>Párrafo dentro de múltiples contenedores anidados.</span></span></p>
          </div>
        </div>
      </article>
    </section>
  `,
};

