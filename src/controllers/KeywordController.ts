import { Request, Response, NextFunction } from 'express';
import { firestore, FieldValue } from "../config/firebase"; 

// THIS IS A STUB FILE. The applicant needs to implement the logic.

const keywordsRef = firestore.collection('keywords');

function formatTimestampField(value: any) {
  if (!value) return value;
  if (typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  return value;
}

function formatDoc(docSnap: any) {
  const data = docSnap.data ? docSnap.data() : docSnap; 
  return {
    id: docSnap.id ?? data?.id ?? null,
    ...Object.keys(data || {}).reduce<Record<string, any>>((acc, key) => {
      if (key === 'createdAt' || key === 'updatedAt') {
        acc[key] = formatTimestampField((data as any)[key]);
      } else {
        acc[key] = (data as any)[key];
      }
      return acc;
    }, {}),
  };
}

export const createKeyword = async (req: Request, res: Response, next: NextFunction) => {
    // try {
    //     // TODO: Implement logic to create a keyword.
    //     // 1. Validate request body (e.g., ensure 'name' is present).
    //     // 2. Call a service function to interact with Firestore.
    //     // 3. Return the newly created keyword with a 201 status code.
    //     res.status(501).json({ message: 'Not Implemented' });
    // } catch (error) {
    //     next(error);
    // }
    try {
    const { name } = req.body ?? {};

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: "'name' is required and must be a non-empty string" });
    }

    const payload = {
      name: name.trim(),
      isActive: true,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    const docRef = await keywordsRef.add(payload);
    const docSnap = await docRef.get();

    return res.status(201).json(formatDoc(docSnap));
  } catch (error) {
    next(error);
  }
};

export const getKeywords = async (req: Request, res: Response, next: NextFunction) => {
    // try {
    //     // TODO: Implement logic to get all keywords with filtering, sorting, and pagination.
    //     // 1. Extract query params (isActive, sortBy, sortOrder, page, limit).
    //     // 2. Build a Firestore query based on the params.
    //     // 3. Call a service function to execute the query.
    //     // 4. Return the list of keywords.
    //     res.status(501).json({ message: 'Not Implemented' });
    // } catch (error) {
    //     next(error);
    // }
     try {
    const {
      isActive: isActiveQuery,
      sortBy: sortByQuery,
      sortOrder: sortOrderQuery,
      page: pageQuery,
      limit: limitQuery,
    } = req.query as Record<string, string | undefined>;

    const sortBy = (sortByQuery && sortByQuery.trim()) || 'createdAt';
    const sortOrder = sortOrderQuery === 'asc' ? 'asc' : 'desc';
    const page = Math.max(Number(pageQuery ?? '1') || 1, 1);
    const limit = Math.min(Math.max(Number(limitQuery ?? '10') || 10, 1), 100); 

    let q: FirebaseFirestore.Query = keywordsRef;

    if (typeof isActiveQuery !== 'undefined') {
      const lower = isActiveQuery.toLowerCase();
      if (lower === 'true' || lower === 'false') {
        q = q.where('isActive', '==', lower === 'true');
      } else {
        return res.status(400).json({ error: "Invalid value for isActive; use 'true' or 'false'" });
      }
    }

    q = q.orderBy(sortBy as string, sortOrder as FirebaseFirestore.OrderByDirection);

    const offset = (page - 1) * limit;
    q = q.limit(limit).offset(offset);

    const snapshot = await q.get();
    const items = snapshot.docs.map(formatDoc);

    return res.status(200).json({
      data: items,
      page,
      limit,
    });
  } catch (error) {
    next(error);
  }
};

export const getKeywordById = async (req: Request, res: Response, next: NextFunction) => {
    // try {
    //     // TODO: Implement logic to get a single keyword.
    //     res.status(501).json({ message: 'Not Implemented' });
    // } catch (error) {
    //     next(error);
    // }
    try {
    const id = req.params.id;
    if (!id) return res.status(400).json({ error: 'Invalid id' });

    const docSnap = await keywordsRef.doc(id).get();
    if (!docSnap.exists) return res.status(404).json({ error: 'Keyword not found' });

    return res.status(200).json(formatDoc(docSnap));
  } catch (error) {
    next(error);
  }
};

export const updateKeyword = async (req: Request, res: Response, next: NextFunction) => {
    // try {
    //     // TODO: Implement logic to update a keyword's name.
    //     res.status(501).json({ message: 'Not Implemented' });
    // } catch (error) {
    //     next(error);
    // }
    try {
    const id = req.params.id;
    const { name } = req.body ?? {};

    if (!id) return res.status(400).json({ error: 'Invalid id' });
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: "'name' is required and must be a non-empty string" });
    }

    const docRef = keywordsRef.doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) return res.status(404).json({ error: 'Keyword not found' });

    await docRef.update({
      name: name.trim(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const updatedSnap = await docRef.get();
    return res.status(200).json(formatDoc(updatedSnap));
  } catch (error) {
    next(error);
  }
};

export const updateKeywordStatus = async (req: Request, res: Response, next: NextFunction) => {
    // try {
    //     // TODO: Implement logic to update a keyword's isActive status.
    //     res.status(501).json({ message: 'Not Implemented' });
    // } catch (error) {
    //     next(error);
    // }
    try {
    const id = req.params.id;
    const { isActive } = req.body ?? {};

    if (!id) return res.status(400).json({ error: 'Invalid id' });

    let parsedStatus: boolean | null = null;
    if (typeof isActive === 'boolean') {
      parsedStatus = isActive;
    } else if (typeof isActive === 'string') {
      const lower = isActive.toLowerCase();
      if (lower === 'true') parsedStatus = true;
      else if (lower === 'false') parsedStatus = false;
    }

    if (parsedStatus === null) {
      return res
        .status(400)
        .json({ error: "Invalid 'isActive' value. Provide boolean true/false or string 'true'/'false'." });
    }

    const docRef = keywordsRef.doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) return res.status(404).json({ error: 'Keyword not found' });

    await docRef.update({
      isActive: parsedStatus,
      updatedAt: FieldValue.serverTimestamp(),
    });

    const updatedSnap = await docRef.get();
    return res.status(200).json(formatDoc(updatedSnap));
  } catch (error) {
    next(error);
  }
};

export const deleteKeyword = async (req: Request, res: Response, next: NextFunction) => {
    // try {
    //     // TODO: Implement logic to delete a keyword.
    //     res.status(501).json({ message: 'Not Implemented' });
    // } catch (error) {
    //     next(error);
    // }
    try {
    const id = req.params.id;
    if (!id) return res.status(400).json({ error: 'Invalid id' });

    const docRef = keywordsRef.doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) return res.status(404).json({ error: 'Keyword not found' });

    await docRef.delete();

    return res.status(200).json({ message: 'Keyword deleted' });
  } catch (error) {
    next(error);
  }
};
