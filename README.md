# Estudo Offline 1.1.0

Aplicativo de estudos pessoal (PWA) para as apostilas **Autoelétrica Profissional** e **Inteligência Artificial**.
Funciona sem internet depois da primeira abertura. Sem conta, sem servidor, R$ 0.

## O que faz
- Importa os PDFs no próprio celular (nada é enviado a servidor).
- Leitura por partes do Sumário, página original ou modo texto, busca sem acento.
- Flashcards com revisões em 1, 3, 7, 15 e 30 dias.
- Quiz com explicação, citação e página.
- Ouvir a página em voz alta (voz do Android).
- Anotações por parte, progresso de leitura, backup e restauração em arquivo.
- Verificação anti-invenção: cada cartão só entra no estudo se a citação estiver, palavra por palavra, na página indicada do PDF.

## Testes
- Unidade: `node --test tests/unit.test.mjs`
- Ponta a ponta (Chrome headless): `python3 tests/e2e.py`

## Privacidade
Os PDFs e os pacotes de estudo **não** fazem parte deste repositório. São importados pelo usuário no celular.

pdf.js © Mozilla, licença Apache 2.0 (`vendor/pdfjs/LICENSE`).
