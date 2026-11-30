const REDIS_KEY = 'avaliacoes_buarcos';
const ADMIN_PIN = process.env.ADMIN_PIN || 'buarcos2026';

const AVALIACOES_INICIAIS = [
    {
        id: 'rev-1',
        apartamento: 'cristal_mar',
        nome: 'Tiago M.',
        pais: 'Portugal',
        plataforma: 'Booking.com',
        nota: '10/10',
        dataEstadia: '2026-08',
        comentario: {
            pt: 'Vista incrível sobre o mar e o pôr do sol no 14.º andar. Apartamento muito limpo, bem equipado e a dois passos da praia.',
            en: 'Amazing sea and sunset views from the 14th floor. Very clean apartment, well equipped, and just steps from the beach.',
            fr: 'Vue incroyable sur la mer et le coucher de soleil au 14e étage. Appartement très propre, bien équipé et à deux pas de la plage.',
            es: 'Vistas increíbles al mar y al atardecer en la 14.ª planta. Apartamento muy limpio, bien equipado y a dos pasos de la playa.'
        }
    },
    {
        id: 'rev-2',
        apartamento: 'tonay_sol',
        nome: 'Claire D.',
        pais: 'França',
        plataforma: 'Airbnb',
        nota: '5★',
        dataEstadia: '2026-07',
        comentario: {
            pt: 'Espaço amplo, acolhedor e ideal para ir em família. Estar mesmo na marginal de Buarcos facilitou muito o dia a dia.',
            en: 'Spacious, welcoming space and ideal for families. Being right on the Buarcos seafront made our stay effortless.',
            fr: 'Espace spacieux, accueillant et idéal en famille. Être directement sur le front de mer de Buarcos a rendu le séjour très pratique.',
            es: 'Espacio amplio, acogedor e ideal para ir en familia. Estar en el paseo marítimo de Buarcos facilitó mucho el día a día.'
        }
    },
    {
        id: 'rev-3',
        apartamento: 'cristal_mar',
        nome: 'Pedro R.',
        pais: 'Portugal',
        plataforma: 'Google',
        nota: '5★',
        dataEstadia: '2026-09',
        comentario: {
            pt: 'Comunicação rápida e simples, Wi-Fi excelente e zona calma mas perto de bons restaurantes e pastelarias.',
            en: 'Fast and easy communication, great Wi-Fi, and a quiet area close to great restaurants and bakeries.',
            fr: 'Communication rapide et simple, excellent Wi-Fi et quartier calme tout en étant proche de bons restaurants.',
            es: 'Comunicación rápida y sencilla, excelente Wi-Fi y zona tranquila pero cerca de buenos restaurantes y pastelerías.'
        }
    }
];

function getRedisConfig() {
    const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) return null;
    return { url: url.replace(/\/+$/, ''), token };
}

async function lerAvaliacoesRedis() {
    const redis = getRedisConfig();
    if (!redis) return AVALIACOES_INICIAIS;

    const getRes = await fetch(`${redis.url}/get/${REDIS_KEY}`, {
        headers: { Authorization: `Bearer ${redis.token}` }
    });
    if (!getRes.ok) return AVALIACOES_INICIAIS;

    const getData = await getRes.json();
    if (!getData || !getData.result) return AVALIACOES_INICIAIS;

    try {
        let parsed = typeof getData.result === 'string' ? JSON.parse(getData.result) : getData.result;
        if (typeof parsed === 'string') parsed = JSON.parse(parsed);
        return Array.isArray(parsed) ? parsed : AVALIACOES_INICIAIS;
    } catch {
        return AVALIACOES_INICIAIS;
    }
}

async function guardarAvaliacoesRedis(lista) {
    const redis = getRedisConfig();
    if (!redis) {
        throw new Error('Redis não configurado');
    }

    const postRes = await fetch(`${redis.url}/set/${REDIS_KEY}`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${redis.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(lista)
    });

    if (!postRes.ok) {
        throw new Error('Erro ao gravar avaliações no Redis');
    }
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

    if (req.method === 'GET') {
        try {
            const { apartamento } = req.query || {};
            let avaliacoes = await lerAvaliacoesRedis();

            if (apartamento && apartamento !== 'todos') {
                avaliacoes = avaliacoes.filter(item => item.apartamento === apartamento);
            }

            return res.status(200).json({
                success: true,
                data: avaliacoes
            });
        } catch (error) {
            return res.status(500).json({ success: false, error: error.message });
        }
    }

    const pinRecebido = req.headers['x-admin-pin'] || req.body?.pin || req.query?.pin;
    if (pinRecebido !== ADMIN_PIN) {
        return res.status(401).json({ success: false, error: 'PIN inválido.' });
    }

    if (req.method === 'POST') {
        try {
            const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
            const { apartamento, nome, pais, plataforma, nota, dataEstadia, comentario, comentarioEn, comentarioFr, comentarioEs } = body;

            if (!nome || !comentario) {
                return res.status(400).json({ success: false, error: 'Nome e comentário são obrigatórios.' });
            }

            const novaAvaliacao = {
                id: `rev-${Date.now()}`,
                apartamento: apartamento === 'tonay_sol' ? 'tonay_sol' : 'cristal_mar',
                nome: String(nome).trim(),
                pais: String(pais || 'Portugal').trim(),
                plataforma: String(plataforma || 'Booking.com').trim(),
                nota: String(nota || '5★').trim(),
                dataEstadia: String(dataEstadia || '').trim(),
                comentario: typeof comentario === 'object'
                    ? comentario
                    : {
                        pt: String(comentario).trim(),
                        en: String(comentarioEn || comentario).trim(),
                        fr: String(comentarioFr || comentario).trim(),
                        es: String(comentarioEs || comentario).trim()
                    }
            };

            const atuais = await lerAvaliacoesRedis();
            const atualizadas = [novaAvaliacao, ...atuais];
            await guardarAvaliacoesRedis(atualizadas);

            return res.status(200).json({ success: true, data: atualizadas });
        } catch (error) {
            return res.status(500).json({ success: false, error: error.message });
        }
    }

    if (req.method === 'DELETE') {
        try {
            const id = req.query?.id || req.body?.id;
            if (!id) {
                return res.status(400).json({ success: false, error: 'ID em falta.' });
            }

            const atuais = await lerAvaliacoesRedis();
            const filtradas = atuais.filter(item => item.id !== id);
            await guardarAvaliacoesRedis(filtradas);

            return res.status(200).json({ success: true, data: filtradas });
        } catch (error) {
            return res.status(500).json({ success: false, error: error.message });
        }
    }

    return res.status(405).json({ success: false, error: 'Método não permitido' });
}
