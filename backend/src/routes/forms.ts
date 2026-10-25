import {Router} from 'express';
import {pool} from '../db/pool.js';

interface FormDefinitionRow {
    id:string;
    slug:string;
    name:string;
    description:string | null;
    version:number;
    status:string;
    schema:unknown;
    submit_config:unknown | null;
    created_at:Date;
    updated_at:Date;
}

function mapFormDefinitionRow(row:FormDefinitionRow){
    return{
        id:row.id,
        slug:row.slug,
        name:row.name,
        description:row.description,
        version:row.version,
        status:row.status,
        schema:row.schema,
        submit_config:row.submit_config,
        created_at:row.created_at.toISOString(),
        updated_at:row.updated_at.toISOString(),

    };
}

const router  = Router();

router.get(`/:slug`,async(req,res) => {
    try{
        const slug = String(req.params.slug ?? '').trim();

        if(!slug){
            res.status(400).json({error:"Slug is required"});
            return;
        }
        const result = await pool.query<FormDefinitionRow>
        (
            `SELECT id, slug, name, description, version, status, schema, submit_config, created_at, updated_at
             FROM form_definitions
             WHERE slug = $1 AND status = 'published'`, 
            [slug],
        );
        const row = result.rows[0];

        if(!row){
            res.status(404).json({error:"Form not found"});
            return;
        }
        res.json(mapFormDefinitionRow(row));

    }catch(error){
        console.error(error);
        res.status(500).json({error:"Internal server error"});
    }

   
}) 

export default router;


